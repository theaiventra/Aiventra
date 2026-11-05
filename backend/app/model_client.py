"""
Provider-agnostic completion with a fallback chain.

Engineering rule 5: a retired model name returning 404 must not take the product
down. Every entry in the chain is tried in order. Rule 4: every third-party call
has a timeout and is guarded.
"""
import asyncio
import json
import logging
import re
from collections import deque
from datetime import datetime, timezone
from typing import Optional

import httpx

from .config import get_settings

log = logging.getLogger("aiventra.model")

ANTHROPIC_URL = "https://api.anthropic.com/v1/messages"
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"


class AllModelsFailed(RuntimeError):
    pass


class NoAPIKey(RuntimeError):
    pass


class _Retryable(Exception):
    """Provider failed in a way that means: try the next model.

    `why` is a short, safe reason code for /health: a status, a finishReason, or
    the provider's own error status and message. Never a key, never a prompt.
    """
    def __init__(self, msg: str, why: str = ""):
        super().__init__(msg)
        self.why = why or msg[:80]


# The last few model failures, for /health. Process-wide on purpose and safe to
# be: it holds reason codes and model names only — no founder content, no keys —
# so it cannot leak one user's data to another (engineering rule 1).
RECENT_FAILURES: deque = deque(maxlen=12)
_KEYLIKE = re.compile(r"(key=)[^&\s\"']+|AIza[0-9A-Za-z_\-]{10,}|sk-ant-[0-9A-Za-z_\-]+")


def _note(model: str, why: str) -> None:
    RECENT_FAILURES.append({
        "at": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"),
        "model": model,
        "why": _KEYLIKE.sub(r"\1[hidden]", why)[:160],
    })


def _http_why(status: int, body: str) -> str:
    """A provider's own error status and message, e.g. 429 RESOURCE_EXHAUSTED:
    'Quota exceeded…'. That is what tells a dead model from an exhausted key."""
    try:
        err = json.loads(body).get("error", {})
        if isinstance(err, dict):
            return f"http {status} {err.get('status') or err.get('type') or ''}: {str(err.get('message', ''))[:110]}"
    except Exception:
        pass
    return f"http {status}"


async def _anthropic(model: str, system: str, prompt: str, max_tokens: int, temperature: float) -> str:
    s = get_settings()
    if not s.anthropic_key:
        raise _Retryable("no anthropic key")
    async with httpx.AsyncClient(timeout=60.0) as client:
        r = await client.post(
            ANTHROPIC_URL,
            headers={
                "x-api-key": s.anthropic_key,
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
            },
            json={
                "model": model,
                "max_tokens": max_tokens,
                "temperature": temperature,
                "system": system,
                "messages": [{"role": "user", "content": prompt}],
            },
        )
    if r.status_code in (400, 401, 403, 404, 429, 500, 502, 503, 529):
        raise _Retryable(f"anthropic {model} -> {r.status_code}: {r.text[:200]}",
                         _http_why(r.status_code, r.text))
    r.raise_for_status()
    data = r.json()
    parts = [b.get("text", "") for b in data.get("content", []) if b.get("type") == "text"]
    text = "".join(parts).strip()
    if not text:
        raise _Retryable(f"anthropic {model} returned empty content")
    return text


# Thinking models count their reasoning against maxOutputTokens, and one that runs
# out mid-thought returns cut-off or empty output. The budgets in this codebase
# were sized for the ANSWER only, so the main model kept truncating its JSON: every
# question and report fell back to written text while plain-text replies worked.
# The headroom is room for the thinking; the caller's number stays the answer size.
THINKING_HEADROOM = 2048


def _gemini_text(data: dict, model: str) -> str:
    """The answer text from a Gemini response, or _Retryable if it is unusable.

    A response stopped by MAX_TOKENS is unusable even when it has some text: for
    JSON it is half an object, and for prose it ends mid-sentence in front of a
    founder. Raising sends the call to the next model instead of passing on junk.
    """
    cand = (data.get("candidates") or [{}])[0]
    reason = cand.get("finishReason", "unknown")
    if reason == "MAX_TOKENS":
        raise _Retryable(f"gemini {model} ran out of output budget (finishReason=MAX_TOKENS)",
                         "finishReason MAX_TOKENS (output budget used up, often by thinking)")
    try:
        text = "".join(p.get("text", "") for p in cand["content"]["parts"]).strip()
    except (KeyError, IndexError, TypeError):
        raise _Retryable(f"gemini {model} returned no content (finishReason={reason})",
                         f"no content, finishReason {reason}")
    if not text:
        raise _Retryable(f"gemini {model} returned empty text (finishReason={reason})",
                         f"empty text, finishReason {reason}")
    return text


async def _gemini(model: str, system: str, prompt: str, max_tokens: int, temperature: float) -> str:
    s = get_settings()
    if not s.gemini_key:
        raise _Retryable("no gemini key")
    async with httpx.AsyncClient(timeout=60.0) as client:
        r = await client.post(
            GEMINI_URL.format(model=model),
            params={"key": s.gemini_key},
            headers={"content-type": "application/json"},
            json={
                "systemInstruction": {"parts": [{"text": system}]},
                "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                "generationConfig": {
                    "maxOutputTokens": max_tokens + THINKING_HEADROOM,
                    "temperature": temperature,
                },
            },
        )
    if r.status_code in (400, 401, 403, 404, 429, 500, 502, 503):
        raise _Retryable(f"gemini {model} -> {r.status_code}: {r.text[:200]}",
                         _http_why(r.status_code, r.text))
    r.raise_for_status()
    return _gemini_text(r.json(), model)


async def complete(
    prompt: str,
    *,
    system: str = "",
    chain: Optional[list[str]] = None,
    max_tokens: int = 1200,
    temperature: float = 0.4,
) -> str:
    s = get_settings()
    if not s.has_any_key():
        raise NoAPIKey(
            "No ANTHROPIC_API_KEY or GEMINI_API_KEY set. Copy .env.example to .env and add at least one."
        )
    primary = list(chain or s.model_chain)
    # Engineering rule 5, applied across chains. Two chains are configured
    # separately (MODEL_CHAIN, EVALUATOR_CHAIN), so one can be dead while the other
    # works — which silently put every question and every report on fallback
    # text while the evaluator carried on fine. If the requested chain is
    # exhausted, try the other chain's models before giving up.
    backup = [m for m in (*s.model_chain, *s.evaluator_chain) if m not in primary]
    last: Optional[Exception] = None
    for i, entry in enumerate(primary + backup):
        provider, _, model = entry.partition(":")
        fn = {"anthropic": _anthropic, "gemini": _gemini}.get(provider)
        if fn is None:
            log.warning("unknown provider in chain: %s", entry)
            continue
        if i == len(primary):
            log.error("every model in the requested chain failed (%s); trying backups %s",
                      ",".join(primary), ",".join(backup))
        try:
            return await fn(model, system, prompt, max_tokens, temperature)
        except (_Retryable, httpx.TimeoutException, httpx.HTTPError) as e:
            log.warning("model %s failed, falling through: %s", entry, e)
            # httpx messages can carry the request URL (and with it the Gemini key),
            # so only the exception's class name is kept for those.
            _note(entry, e.why if isinstance(e, _Retryable) else type(e).__name__)
            last = e
            continue
    raise AllModelsFailed(f"every model in the chain failed. last error: {last}")


_FENCE = re.compile(r"^```(?:json)?\s*|\s*```$", re.MULTILINE)


def extract_json(raw: str) -> Optional[dict]:
    """Models wrap JSON in prose and fences. Try increasingly forgiving parses."""
    if not raw:
        return None
    for candidate in (raw, _FENCE.sub("", raw).strip()):
        try:
            v = json.loads(candidate)
            if isinstance(v, dict):
                return v
        except json.JSONDecodeError:
            pass
    start, end = raw.find("{"), raw.rfind("}")
    if start != -1 and end > start:
        try:
            v = json.loads(raw[start:end + 1])
            if isinstance(v, dict):
                return v
        except json.JSONDecodeError:
            return None
    return None


async def complete_json(
    prompt: str,
    *,
    system: str = "",
    chain: Optional[list[str]] = None,
    max_tokens: int = 1200,
    temperature: float = 0.3,
) -> Optional[dict]:
    """One repair attempt, then give up. Callers decide the safe default."""
    raw = await complete(prompt, system=system, chain=chain, max_tokens=max_tokens, temperature=temperature)
    parsed = extract_json(raw)
    if parsed is not None:
        return parsed
    log.warning("JSON parse failed, attempting repair")
    _note(",".join(chain or get_settings().model_chain),
          # Shape only. The text itself can quote a founder's answers, and /health
          # is public, so none of it is kept.
          f"unreadable JSON ({len(raw)} chars, starts with {{: {raw.lstrip().startswith('{')}, "
          f"ends with }}: {raw.rstrip().endswith('}')})")
    repair = (
        "The following was supposed to be a single JSON object and is not valid. "
        "Return ONLY the corrected JSON object, no prose, no code fences.\n\n" + raw[:4000]
    )
    try:
        raw2 = await complete(repair, system="You output only valid JSON.", chain=chain,
                              max_tokens=max_tokens, temperature=0.0)
        fixed = extract_json(raw2)
        if fixed is not None:
            return fixed
    except Exception as e:
        log.warning("repair call failed: %s", e)

    # The requested chain answered, twice, with nothing readable. That is not an
    # exception, so complete() never reached the other chain on its own. Ask the
    # other chain's models once before the caller falls back to written text.
    s = get_settings()
    primary = list(chain or s.model_chain)
    backup = [m for m in (*s.model_chain, *s.evaluator_chain) if m not in primary]
    if not backup:
        return None
    log.error("no readable JSON from %s; asking backups %s", ",".join(primary), ",".join(backup))
    try:
        raw3 = await complete(prompt, system=system, chain=backup,
                              max_tokens=max_tokens, temperature=temperature)
        return extract_json(raw3)
    except Exception as e:
        log.warning("backup chain failed too: %s", e)
        return None
