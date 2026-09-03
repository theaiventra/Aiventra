"""
Answering the founder when they ask US something.

"What do you mean by that?" is not a bad answer — it is someone trying to answer
properly. Rewording the question silently, which is what used to happen, ignores
what they actually said. This module replies.

Two rules it exists to enforce:
  - the reply explains, then puts the same question back, so the interview does
    not stall or lose its place
  - none of this reaches the transcript, so a request for help can never be
    quoted in the report as though it were the founder's answer
"""
import logging

from .glossary import GLOSSARY, terms_for
from .models import AREA_HINTS, AREA_INTENT, ProbeArea, StartupProfile
from .model_client import NoAPIKey, complete

log = logging.getLogger("aiventra.explain")

# After this many explanations in a row, the wording is the problem, not their
# understanding. Stop explaining and ask a different way.
MAX_HELP = 3

SYSTEM = """You are helping a founder who does not have a startup background and has asked
you what one of your questions means. They are not stupid and they are not stalling — your
question was unclear to them.

Reply in this shape, in plain English, under 70 words total:
1. What the question is really asking, in everyday words.
2. Why it is worth knowing, in one short clause.
3. A concrete example of an answer that would work for THEIR business.
4. The question again, simply worded.

Rules:
- Never explain a business word using another business word.
- Never make them feel slow. No "as I said", no "simply", no "obviously".
- Say plainly that "I don't know" or "I haven't looked into that" is a fine answer.
- No lists, no numbering, no headings. Write it as you would say it out loud.
- British English. No em dashes."""


def _glossary_context(area: ProbeArea) -> str:
    defs = terms_for(area)
    if not defs:
        return ""
    return "\n".join(f"- {d['term']}: {d['meaning']} {d.get('example', '')}" for d in defs)


def _word_lookup(message: str) -> str:
    """If they asked what a specific word means, put our own definition in front
    of the model so the answer matches the glossary rather than drifting."""
    low = message.lower()
    hits = [
        f"- {term}: {meaning} {example}"
        for term, (meaning, example) in GLOSSARY.items()
        if term in low
    ]
    return "\n".join(hits[:3])


def fallback(area: ProbeArea, question: str) -> str:
    """Used when the model is unavailable. Built from the hint we already wrote,
    so the founder still gets a real explanation rather than an apology."""
    hint = AREA_HINTS.get(area, "")
    intent = AREA_INTENT.get(area, "your business")
    return (
        f"Of course. This question is asking about {intent}. {hint} "
        f"If you have not looked into it yet, saying so is a perfectly good answer. "
        f"So: {question}"
    ).strip()


async def answer(
    profile: StartupProfile,
    area: ProbeArea,
    question: str,
    message: str,
) -> str:
    """Reply to a founder's question about the question."""
    prompt = f"""THEIR STARTUP: {profile.name} — {profile.oneLiner}
WHO IT IS FOR: {profile.targetCustomer or 'not said yet'}

THE QUESTION YOU ASKED THEM: {question}

WHAT THAT QUESTION IS TRYING TO LEARN: {AREA_INTENT.get(area, '')}

WHAT WE MEAN BY THE WORDS IN IT:
{_glossary_context(area) or '(nothing to define)'}
{_word_lookup(message)}

WHAT THEY SAID BACK: {message}

Answer them, then ask the question again in simpler words."""

    try:
        text = await complete(prompt, system=SYSTEM, max_tokens=260, temperature=0.4)
    except NoAPIKey:
        raise
    except Exception as e:
        log.warning("explain failed for %s, using written fallback: %s", area, e)
        return fallback(area, question)

    cleaned = " ".join((text or "").split())
    # Too short to be an explanation, so it is not one.
    if len(cleaned.split()) < 12:
        return fallback(area, question)
    return cleaned[:800]
