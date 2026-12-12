"""
Provider-agnostic completion with a fallback chain.

Engineering rule 5: a retired model name returning 404 must not take the product
down. Every entry in the chain is tried in order. Rule 4: every third-party call
has a timeout and is guarded.
"""
import asyncio
import functools
import json
import logging
import os
import re
from collections import deque
from contextvars import ContextVar
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Literal, Optional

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
    def __init__(self, msg: str, why: str = "", status: int = 0):
        super().__init__(msg)
        self.why = why or msg[:80]
        self.status = status
        # Worth another try on the SAME model (busy, or a per-minute limit)?
        self.transient = status in (500, 502, 503, 529)
        # Seconds the provider asked us to wait, if it said.
        self.wait: Optional[float] = None


# The last few model failures, for /health. Process-wide on purpose and safe to
# be: it holds reason codes and model names only — no founder content, no keys —
# so it cannot leak one user's data to another (engineering rule 1).
RECENT_FAILURES: deque = deque(maxlen=12)
_KEYLIKE = re.compile(
    r"(key=)[^&\s\"']+|AIza[0-9A-Za-z_\-]{10,}|AQ\.[0-9A-Za-z_\-]{20,}|sk-ant-[0-9A-Za-z_\-]+"
)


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


_CLAUDE_MAJOR = re.compile(r"^claude-[a-z]+-(\d+)")
# Thinking depth for Claude 5-generation models. "low" keeps short JSON answers
# fast and cheap; raise it with ANTHROPIC_EFFORT if reports need more depth.
ANTHROPIC_EFFORT = os.getenv("ANTHROPIC_EFFORT", "low")


def _claude_5_or_later(model: str) -> bool:
    m = _CLAUDE_MAJOR.match(model)
    return bool(m) and int(m.group(1)) >= 5


def _anthropic_body(model: str, system: str, prompt: str, max_tokens: int,
                    document: Optional[str] = None) -> dict:
    """The request body for one Claude call.

    Never sends temperature: current models (Sonnet 5.5, Haiku 5.5) reject it
    with a 400, which would fail every call. On 5-generation models thinking is
    on by default and counts toward max_tokens, so it is turned down and given
    the same headroom as Gemini — the caller's number stays the answer size.

    document: a PDF as base64. It goes first, as a document block, with the
    question after it (the order the Claude docs give for PDFs).
    """
    content: object = prompt
    if document:
        content = [
            {"type": "document",
             "source": {"type": "base64", "media_type": "application/pdf", "data": document}},
            {"type": "text", "text": prompt},
        ]
    body = {
        "model": model,
        "max_tokens": max_tokens,
        "system": system,
        "messages": [{"role": "user", "content": content}],
    }
    if _claude_5_or_later(model):
        effort = _effort_now()
        body["max_tokens"] = max_tokens + EFFORT_HEADROOM.get(effort, THINKING_HEADROOM)
        body["output_config"] = {"effort": effort}
    return body


def _anthropic_failure(model: str, status: int, text: str) -> "_Retryable":
    """A 429 that is a per-minute rate limit clears in seconds and is worth a
    retry; a spend-cap 429 never clears by waiting. Anthropic tells them apart
    with error.details.error_code."""
    transient = status in RETRY_STATUSES
    if status == 429:
        try:
            details = (json.loads(text).get("error") or {}).get("details") or {}
            transient = details.get("error_code") != "enforced_spend_limit_reached"
        except Exception:
            transient = True
    e = _Retryable(f"anthropic {model} -> {status}: {text[:200]}", _http_why(status, text), status)
    e.transient = transient
    return e


def _anthropic_text(data: dict, model: str) -> str:
    if data.get("stop_reason") == "max_tokens":
        raise _Retryable(f"anthropic {model} ran out of output budget (stop_reason=max_tokens)",
                         "stop_reason max_tokens (output budget used up, often by thinking)")
    parts = [b.get("text", "") for b in data.get("content", []) if b.get("type") == "text"]
    text = "".join(parts).strip()
    if not text:
        raise _Retryable(f"anthropic {model} returned empty content",
                         f"empty content, stop_reason {data.get('stop_reason')}")
    return text


async def _anthropic(model: str, system: str, prompt: str, max_tokens: int, temperature: float,
                     document: Optional[str] = None) -> str:
    s = get_settings()
    if not s.anthropic_key:
        raise _Retryable("no anthropic key")
    timeout = EFFORT_TIMEOUT.get(_effort_now(), 90.0)
    if document:
        # Reading every page of a PDF takes far longer than a short text answer.
        timeout = max(timeout, PDF_TIMEOUT)
    async with httpx.AsyncClient(timeout=timeout) as client:
        r = await client.post(
            ANTHROPIC_URL,
            headers={
                "x-api-key": s.anthropic_key,
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
            },
            json=_anthropic_body(model, system, prompt, max_tokens, document),
        )
    if r.status_code in (400, 401, 403, 404, 413, 429, 500, 502, 503, 529):
        e = _anthropic_failure(model, r.status_code, r.text)
        retry_after = r.headers.get("retry-after") if hasattr(r, "headers") else None
        try:
            e.wait = min(10.0, float(retry_after)) if retry_after else None
        except ValueError:
            e.wait = None
        raise e
    r.raise_for_status()
    return _anthropic_text(r.json(), model)


# Thinking models count their reasoning against maxOutputTokens, and one that runs
# out mid-thought returns cut-off or empty output. The budgets in this codebase
# were sized for the ANSWER only, so the main model kept truncating its JSON: every
# question and report fell back to written text while plain-text replies worked.
# The headroom is room for the thinking; the caller's number stays the answer size.
THINKING_HEADROOM = 2048
# Claude 5 models think as hard as their effort says, and that thinking spends
# max_tokens too: a "high" call given the "low" headroom stops mid-thought and no
# answer arrives. max_tokens is a ceiling, not a charge — only tokens actually
# generated are billed — so the deeper levels get far more room.
EFFORT_HEADROOM = {"low": THINKING_HEADROOM, "medium": 6000, "high": 12000,
                   "xhigh": 20000, "max": 32000}
# Deeper thinking also takes longer. A timeout sized for "low" would cut "max" off.
EFFORT_TIMEOUT = {"low": 90.0, "medium": 120.0, "high": 180.0, "xhigh": 240.0, "max": 300.0}
# A call that carries a PDF: Claude reads each page as text and as an image.
PDF_TIMEOUT = 240.0


# ------------------------------------------------- choosing the model per request
# Settings -> AI model on the site can choose, for one browser's requests, which
# Claude model writes the questions and the report, which one checks each answer,
# and how hard each one thinks. A request picks from this fixed list by key; it
# can never name a model, so nobody can point the server at anything else.
MODEL_OPTIONS: dict[str, dict[str, str]] = {
    "opus": {"id": "anthropic:claude-opus-5-5", "label": "Claude Opus 5.5",
             "note": "Deepest thinking. Slowest and most expensive."},
    "sonnet": {"id": "anthropic:claude-sonnet-5-5", "label": "Claude Sonnet 5.5",
               "note": "Strong and balanced. The usual choice."},
    "haiku": {"id": "anthropic:claude-haiku-5-5", "label": "Claude Haiku 5.5",
              "note": "Fastest and cheapest."},
}
# Every current Claude model accepts all five. Each step up thinks longer and
# costs more; "max" chases the last bit of quality regardless of cost.
EFFORTS = ("low", "medium", "high", "xhigh", "max")
Role = Literal["main", "checker"]


@dataclass(frozen=True)
class Choice:
    """One request's picks. None means: use what the server is configured with."""
    main: Optional[str] = None
    main_effort: Optional[str] = None
    checker: Optional[str] = None
    checker_effort: Optional[str] = None


# Per request, not per process. Each request runs in its own task with its own
# copy of these, so one founder's choice can never reach another founder's calls.
_CHOICE: ContextVar[Choice] = ContextVar("aiventra_choice", default=Choice())
# The effort of the call in flight, set by complete() for the role it serves.
_EFFORT: ContextVar[Optional[str]] = ContextVar("aiventra_effort", default=None)


def use_choice(choice: Choice) -> None:
    _CHOICE.set(choice)


def current_choice() -> Choice:
    return _CHOICE.get()


def _put_first(key: Optional[str], chain: list[str]) -> list[str]:
    """The chosen model first, with the configured chain behind it as backup."""
    if not key or key not in MODEL_OPTIONS:
        return list(chain)
    first = MODEL_OPTIONS[key]["id"]
    return [first] + [m for m in chain if m != first]


def chain_for(role: Role = "main") -> list[str]:
    """main writes questions, reports and replies; checker judges each answer."""
    s, c = get_settings(), _CHOICE.get()
    if role == "checker":
        return _put_first(c.checker, s.evaluator_chain)
    return _put_first(c.main, s.model_chain)


def effort_for(role: Role = "main") -> str:
    c = _CHOICE.get()
    chosen = c.checker_effort if role == "checker" else c.main_effort
    return chosen if chosen in EFFORTS else ANTHROPIC_EFFORT


def _effort_now() -> str:
    return _EFFORT.get() or ANTHROPIC_EFFORT


def label_for(entry: str) -> str:
    """'anthropic:claude-sonnet-5-5' -> 'Claude Sonnet 5.5', for showing defaults."""
    for opt in MODEL_OPTIONS.values():
        if opt["id"] == entry:
            return opt["label"]
    return entry.partition(":")[2] or entry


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
            # In a header, never in the URL: URLs get logged, and the key was
            # appearing in plain text in the Render logs on every call.
            headers={"content-type": "application/json", "x-goog-api-key": s.gemini_key},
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
                         _http_why(r.status_code, r.text), r.status_code)
    r.raise_for_status()
    return _gemini_text(r.json(), model)


# A full report fans out to about fifteen model calls at once. On a free or
# low-tier key that burst is answered with 503 "service unavailable" and 429
# "too many requests", and every refused call becomes a hollow report section.
# Queuing them costs a few seconds; dropping them costs the report.
MAX_CONCURRENT = max(1, int(os.getenv("MODEL_CONCURRENCY", "4")))
_SEMAPHORES: dict = {}


def _slot() -> asyncio.Semaphore:
    """One semaphore per event loop: a semaphore bound to one loop cannot be
    awaited from another, and tests run several loops."""
    loop = asyncio.get_running_loop()
    sem = _SEMAPHORES.get(loop)
    if sem is None:
        sem = _SEMAPHORES[loop] = asyncio.Semaphore(MAX_CONCURRENT)
    return sem


# 503 means "busy right now" and usually clears in seconds, so the same model is
# worth another try. 429 "exceeded your current quota" does not clear by waiting,
# so it falls straight through to the next model.
RETRY_STATUSES = {500, 502, 503, 529}
RETRY_DELAYS = (1.5, 4.0)


async def _call_with_retry(fn, entry, model, system, prompt, max_tokens, temperature) -> str:
    for attempt in range(len(RETRY_DELAYS) + 1):
        try:
            async with _slot():
                return await fn(model, system, prompt, max_tokens, temperature)
        except _Retryable as e:
            if not e.transient or attempt == len(RETRY_DELAYS):
                raise
            _note(entry, f"{e.why} (retrying)")
            await asyncio.sleep(e.wait if e.wait else RETRY_DELAYS[attempt])
    raise AssertionError("unreachable")


async def complete(
    prompt: str,
    *,
    system: str = "",
    chain: Optional[list[str]] = None,
    role: Role = "main",
    max_tokens: int = 1200,
    temperature: float = 0.4,
) -> str:
    s = get_settings()
    if not s.has_any_key():
        raise NoAPIKey(
            "No ANTHROPIC_API_KEY or GEMINI_API_KEY set. Copy .env.example to .env and add at least one."
        )
    primary = list(chain or chain_for(role))
    # Engineering rule 5, applied across chains. Two chains are configured
    # separately (MODEL_CHAIN, EVALUATOR_CHAIN), so one can be dead while the other
    # works — which silently put every question and every report on fallback
    # text while the evaluator carried on fine. If the requested chain is
    # exhausted, try the other chain's models before giving up.
    backup = [m for m in (*chain_for("main"), *chain_for("checker")) if m not in primary]
    last: Optional[Exception] = None
    effort = _EFFORT.set(effort_for(role))
    try:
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
                return await _call_with_retry(fn, entry, model, system, prompt, max_tokens, temperature)
            except (_Retryable, httpx.TimeoutException, httpx.HTTPError) as e:
                log.warning("model %s failed, falling through: %s", entry, e)
                # httpx messages can carry the request URL (and with it the Gemini key),
                # so only the exception's class name is kept for those.
                _note(entry, e.why if isinstance(e, _Retryable) else type(e).__name__)
                last = e
                continue
    finally:
        _EFFORT.reset(effort)
    raise AllModelsFailed(f"every model in the chain failed. last error: {last}")


async def complete_pdf(prompt: str, pdf_b64: str, *, system: str = "", max_tokens: int = 2000,
                       effort: str = "medium") -> tuple[str, str]:
    """Ask Claude about one PDF. Returns (answer, the model that gave it).

    Claude only, on purpose. The PDF here is a founder's bank statement, and the
    upload card names the one company whose model reads it. Falling through to
    another provider, as complete() does, would send it somewhere the founder
    was never told about. So the chain is the Claude models already configured,
    in order, and nothing else.
    """
    s = get_settings()
    if not s.anthropic_key:
        raise NoAPIKey("Reading a PDF needs ANTHROPIC_API_KEY on the server.")
    chain: list[str] = []
    for entry in (*chain_for("main"), *chain_for("checker")):
        if entry.startswith("anthropic:") and entry not in chain:
            chain.append(entry)
    if not chain:
        raise AllModelsFailed("no Claude model in MODEL_CHAIN or EVALUATOR_CHAIN to read a PDF")
    fn = functools.partial(_anthropic, document=pdf_b64)
    last: Optional[Exception] = None
    token = _EFFORT.set(effort if effort in EFFORTS else ANTHROPIC_EFFORT)
    try:
        for entry in chain:
            model = entry.partition(":")[2]
            try:
                text = await _call_with_retry(fn, entry, model, system, prompt, max_tokens, 0.0)
                return text, entry
            except (_Retryable, httpx.TimeoutException, httpx.HTTPError) as e:
                # Never the exception text of an httpx error: it can carry the body.
                log.warning("model %s could not read the PDF, trying the next: %s", entry,
                            e.why if isinstance(e, _Retryable) else type(e).__name__)
                _note(entry, e.why if isinstance(e, _Retryable) else type(e).__name__)
                last = e
    finally:
        _EFFORT.reset(token)
    raise AllModelsFailed(
        f"no Claude model could read the PDF. last error: "
        f"{last.why if isinstance(last, _Retryable) else type(last).__name__}")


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
    role: Role = "main",
    max_tokens: int = 1200,
    temperature: float = 0.3,
) -> Optional[dict]:
    """One repair attempt, then give up. Callers decide the safe default."""
    raw = await complete(prompt, system=system, chain=chain, role=role,
                         max_tokens=max_tokens, temperature=temperature)
    parsed = extract_json(raw)
    if parsed is not None:
        return parsed
    log.warning("JSON parse failed, attempting repair")
    _note(",".join(chain or chain_for(role)),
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
                              role=role, max_tokens=max_tokens, temperature=0.0)
        fixed = extract_json(raw2)
        if fixed is not None:
            return fixed
    except Exception as e:
        log.warning("repair call failed: %s", e)

    # The requested chain answered, twice, with nothing readable. That is not an
    # exception, so complete() never reached the other chain on its own. Ask the
    # other chain's models once before the caller falls back to written text.
    primary = list(chain or chain_for(role))
    backup = [m for m in (*chain_for("main"), *chain_for("checker")) if m not in primary]
    if not backup:
        return None
    log.error("no readable JSON from %s; asking backups %s", ",".join(primary), ",".join(backup))
    try:
        raw3 = await complete(prompt, system=system, chain=backup, role=role,
                              max_tokens=max_tokens, temperature=temperature)
        return extract_json(raw3)
    except Exception as e:
        log.warning("backup chain failed too: %s", e)
        return None
