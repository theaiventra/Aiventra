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
    """Provider failed in a way that means: try the next model."""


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
        raise _Retryable(f"anthropic {model} -> {r.status_code}: {r.text[:200]}")
    r.raise_for_status()
    data = r.json()
    parts = [b.get("text", "") for b in data.get("content", []) if b.get("type") == "text"]
    text = "".join(parts).strip()
    if not text:
        raise _Retryable(f"anthropic {model} returned empty content")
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
                "generationConfig": {"maxOutputTokens": max_tokens, "temperature": temperature},
            },
        )
    if r.status_code in (400, 401, 403, 404, 429, 500, 502, 503):
        raise _Retryable(f"gemini {model} -> {r.status_code}: {r.text[:200]}")
    r.raise_for_status()
    data = r.json()
    # finishReason says WHY nothing came back: MAX_TOKENS (the budget ran out,
    # often on thinking), SAFETY, or a model that is being retired. Without it
    # the log only says "empty", which is how a dead chain went unnoticed.
    cand = (data.get("candidates") or [{}])[0]
    reason = cand.get("finishReason", "unknown")
    try:
        text = "".join(p.get("text", "") for p in cand["content"]["parts"]).strip()
    except (KeyError, IndexError, TypeError):
        raise _Retryable(f"gemini {model} returned no content (finishReason={reason})")
    if not text:
        raise _Retryable(f"gemini {model} returned empty text (finishReason={reason})")
    return text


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
    repair = (
        "The following was supposed to be a single JSON object and is not valid. "
        "Return ONLY the corrected JSON object, no prose, no code fences.\n\n" + raw[:4000]
    )
    try:
        raw2 = await complete(repair, system="You output only valid JSON.", chain=chain,
                              max_tokens=max_tokens, temperature=0.0)
        return extract_json(raw2)
    except Exception as e:
        log.warning("repair call failed: %s", e)
        return None
