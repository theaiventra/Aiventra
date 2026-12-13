"""
Anti-fabrication gates. PURE — no network.

Ported from the Career Evidence Vault in ResumeForge: a claim may only enter the
output if it is traceable to something the founder actually said. A general
chatbot will happily invent a flattering number; this refuses to.
"""
import re
from typing import Optional

_WS = re.compile(r"\s+")
_NUM = re.compile(r"\d[\d,]*\.?\d*")
# Explicit business-metric assertions are not ordinals. Require a matching
# metric and number in the founder's text, even for small values.
_METRICS = {
    "customers": r"(?:customers?|clients?)",
    "paying_customers": r"paying\s+(?:customers?|clients?)",
    "users": r"users?",
    "active_users": r"active\s+users?",
    "revenue": r"(?:revenue|turnover|arr|mrr)",
    "waitlist": r"waitlist(?:\s+signups?)?",
    "survey": r"survey\s+responses?",
}
_NUMBER = r"(?<!\w)(\d[\d,]*(?:\.\d+)?)\b"


def _metric_numbers(text: str) -> dict[str, set[str]]:
    text = normalise(text)
    result: dict[str, set[str]] = {}
    for key, metric in _METRICS.items():
        before = _NUMBER + r"\s*(?:in\s+)?" + metric + r"\b"
        after = r"\b" + metric + r"\s*(?:is|was|were|of|hit|has|reached|:)?\s*(?:[$₹€£]\s*)?" + _NUMBER
        result[key] = {n.replace(",", "") for pattern in (before, after)
                       for n in re.findall(pattern, text)}
    result["waitlist"].update(n.replace(",", "") for n in re.findall(
        _NUMBER + r"\s+(?:people|users|signups)\s+(?:on|in)\s+(?:the\s+)?waitlist\b", text))
    return result


def normalise(text: str) -> str:
    return _WS.sub(" ", text or "").strip().lower()


def verify_quote(quote: str, source: str) -> Optional[str]:
    """Return the quote if it appears verbatim in source, else None."""
    if not quote or not quote.strip():
        return None
    if normalise(quote) in normalise(source):
        return quote.strip()
    return None


def _numbers(text: str) -> set[str]:
    return {n.replace(",", "").rstrip(".") for n in _NUM.findall(text or "")}


def unsupported_numbers(text: str, transcript_text: str) -> set[str]:
    """Numbers in text that never appeared in what the founder said.

    Small integers are ignored only when they are not explicit business
    metrics. Metric association is a conservative lexical check, not
    semantic proof or independent verification.
    """
    said = _numbers(transcript_text)
    asserted = _metric_numbers(text)
    evidence = _metric_numbers(transcript_text)
    out: set[str] = {n for metric, numbers in asserted.items()
                     for n in numbers if n not in evidence.get(metric, set())}
    for n in _numbers(text):
        if n in said:
            continue
        try:
            if abs(float(n)) <= 10:
                continue
        except ValueError:
            continue
        out.add(n)
    return out


def strip_unsupported_claims(body: str, transcript_text: str) -> str:
    """Remove any sentence containing a number the founder never mentioned."""
    if not body:
        return body
    sentences = re.split(r"(?<=[.!?])\s+", body)
    kept = [s for s in sentences if not unsupported_numbers(s, transcript_text)]
    return " ".join(kept).strip() or ""


def transcript_text(transcript) -> str:
    """Flatten answers into one searchable blob. Questions are excluded on
    purpose — the AI's own wording must never validate the AI's own claim."""
    parts: list[str] = []
    for t in transcript:
        answer = getattr(t, "answer", None) if not isinstance(t, dict) else t.get("answer")
        if answer:
            parts.append(str(answer))
    return " ".join(parts)
