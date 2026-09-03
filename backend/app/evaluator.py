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
from .models import AREA_INTENT, SPECULATIVE_AREAS, EvaluatorOutput, ProbeArea, Verdict
from .verify import verify_quote

log = logging.getLogger("aiventra.evaluator")

SYSTEM = """You are reading a founder's answer to a question about their startup and
deciding how complete it was. Your judgement decides whether we ask again, so be fair.

Assume good faith. Most short or incomplete answers are not evasion — the person either
did not understand the question, or genuinely does not have the information yet. Those
are different things and must be labelled differently.

- "answered" — responsive and specific enough to be useful. It does NOT have to be a good
  answer or a complete one. If they gave a real, relevant response, this is the label.

- "conceded" — they honestly said they do not know, have not researched it, have not
  launched, or have not decided yet. This is a GOOD and useful answer. Never mark it
  vague or dodged. We do not ask again.

- "unclear" — their answer suggests they misread the question, or answered a different
  question by accident. This means OUR wording was poor. Prefer this over "dodged"
  whenever there is any doubt.

- "vague" — on topic and clearly understood, but too general to be useful. Adjectives
  where a specific would help ("a lot of interest"), or a broad category where a narrower
  one was asked for. Only use this when they plainly understood and still stayed general.

- "dodged" — they clearly understood, had something to say, and deliberately changed the
  subject or refused. This should be RARE. If you are hesitating between "dodged" and
  anything else, choose the other one.

Output ONLY a JSON object, no prose and no code fences:
{"verdict":"answered|conceded|unclear|vague|dodged","missing":"<=12 words, plainly stating what extra detail would help; empty if answered or conceded","quote":"exact substring of their answer, empty unless it illustrates the gap","followup":"one clear, courteous question asking about the same point again; empty if answered or conceded"}

The "quote" MUST be copied character-for-character from their answer. Never paraphrase.
The "followup" must never imply they avoided the question."""


async def evaluate(question: str, answer: str, area: ProbeArea) -> EvaluatorOutput:
    s = get_settings()
    speculative = area in SPECULATIVE_AREAS
    extra = (
        "\n\nIMPORTANT: this question asks about the future, so there is no correct answer and "
        "no way to be precise. Any genuine attempt to describe a direction counts as "
        "\"answered\", however broad or uncertain. If they say they have not thought that far "
        "ahead, or are not sure, label it \"conceded\" \u2014 that is honest and useful. "
        "Never label this question \"vague\" or \"dodged\"."
        if speculative else ""
    )

    prompt = f"""The question was about {AREA_INTENT[area]}.

QUESTION ASKED: {question}

THEIR ANSWER: {answer}

Label the answer.{extra}"""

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

    # A forward-looking question cannot be answered wrongly. Enforce it here as
    # well as in the prompt, so a stray model output cannot penalise the founder.
    if speculative and verdict in (Verdict.PARTIAL, Verdict.DODGED):
        verdict = Verdict.ANSWERED

    # A quote that is not verbatim is dropped. The verdict survives.
    quote = verify_quote(str(data.get("quote", "")), answer) or ""

    return EvaluatorOutput(
        verdict=verdict,
        missing=str(data.get("missing", ""))[:160],
        quote=quote,
        followup=str(data.get("followup", ""))[:400],
    )


def _fallback(answer: str) -> EvaluatorOutput:
    """On failure, ask again politely rather than accusing anyone of anything.
    UNCLEAR (not VAGUE) is the safe default: it rephrases instead of pressing."""
    return EvaluatorOutput(
        verdict=Verdict.UNCLEAR,
        missing="could not read that answer clearly",
        quote="",
        followup="Sorry, let me put that a different way. Could you say a bit more about this?",
    )
