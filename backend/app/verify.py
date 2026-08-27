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

    Small integers are ignored: they are almost always list positions,
    priorities or scores rather than fabricated claims about the business.
    """
    said = _numbers(transcript_text)
    out: set[str] = set()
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
