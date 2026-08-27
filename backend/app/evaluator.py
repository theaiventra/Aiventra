"""
The evaluator. One model call per answer, classifying it only.

It never decides what happens next — engine.py does that. On any failure it
defaults to VAGUE, never ANSWERED: if this breaks, the interviewer should get
tougher, not softer. A soft failure is indistinguishable from a general chatbot
and would silently destroy the only thing that makes this product different.
"""
import logging

from .config import get_settings
from .model_client import NoAPIKey, complete_json
from .models import AREA_INTENT, EvaluatorOutput, ProbeArea, Verdict
from .verify import verify_quote

log = logging.getLogger("aiventra.evaluator")

SYSTEM = """You judge whether a startup founder actually answered an investor's question.

You are strict. Founders hedge, and your job is to notice. Specifically:
- "answered" — concrete and responsive. Named numbers, named people, named facts, or an honest specific description. It does NOT have to be a good answer, only a real one.
- "vague" — responsive in shape but empty of substance. Adjectives instead of numbers ("a lot of interest", "great feedback"), generalities instead of specifics ("students", "businesses"), or claims with no basis given.
- "dodged" — did not engage with what was asked. Answered a different question, pivoted to a pitch, or deflected.
- "conceded" — honestly admitted they do not know, have not done it, or have no data. This is a GOOD outcome and must not be marked vague. Reward the honesty.

Output ONLY a JSON object, no prose and no code fences:
{"verdict":"answered|vague|dodged|conceded","missing":"<=12 words on what was absent, empty if answered","quote":"exact substring of their answer showing the problem, empty if answered","followup":"one sharp question re-asking the same point, empty if answered or conceded"}

The "quote" MUST be copied character-for-character from the founder's answer. Never paraphrase it."""


async def evaluate(question: str, answer: str, area: ProbeArea) -> EvaluatorOutput:
    s = get_settings()
    prompt = f"""The investor asked about {AREA_INTENT[area]}.

QUESTION: {question}

FOUNDER'S ANSWER: {answer}

Judge the answer."""

    try:
        data = await complete_json(
            prompt, system=SYSTEM, chain=s.evaluator_chain, max_tokens=400, temperature=0.1
        )
    except NoAPIKey:
        raise  # misconfiguration must surface
    except Exception as e:
        log.warning("evaluator call failed, defaulting to VAGUE: %s", e)
        return _fallback(answer)

    if not data:
        log.warning("evaluator returned unparseable output, defaulting to VAGUE")
        return _fallback(answer)

    raw_verdict = str(data.get("verdict", "")).strip().lower()
    try:
        verdict = Verdict(raw_verdict)
    except ValueError:
        log.warning("evaluator returned unknown verdict %r, defaulting to VAGUE", raw_verdict)
        return _fallback(answer)

    # A quote that is not verbatim is dropped. The verdict survives.
    quote = verify_quote(str(data.get("quote", "")), answer) or ""

    return EvaluatorOutput(
        verdict=verdict,
        missing=str(data.get("missing", ""))[:160],
        quote=quote,
        followup=str(data.get("followup", ""))[:400],
    )


def _fallback(answer: str) -> EvaluatorOutput:
    return EvaluatorOutput(
        verdict=Verdict.VAGUE,
        missing="could not verify that answer",
        quote="",
        followup="Let me put that differently — can you give me something concrete? A number, a name, or a specific example.",
    )
