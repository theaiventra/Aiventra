"""Writes the next question in the archetype's voice. Phrasing only — the engine
has already decided which area to ask about and whether this is a follow-up."""
import logging

from .models import AREA_INTENT, ARCHETYPES, ProbeArea, StartupProfile, Turn
from .model_client import NoAPIKey, complete

log = logging.getLogger("aiventra.questioner")

FALLBACK: dict[ProbeArea, str] = {
    ProbeArea.PROBLEM_EVIDENCE:
        "What problem does your product solve, and have you spoken to anyone who has it?",
    ProbeArea.CUSTOMER_SPECIFICITY:
        "Who is your product for? A specific description is more useful than a broad category.",
    ProbeArea.WHY_NOW:
        "Why is now a good time to build this? Something may have changed recently that makes it possible or needed.",
    ProbeArea.FREE_SUBSTITUTE:
        "If your product did not exist, what would your target customers most likely do instead?",
    ProbeArea.TRACTION:
        "If you have measured any early results so far, what numbers do you have?",
    ProbeArea.BUSINESS_MODEL:
        "How would the product make money? It helps to know who pays, roughly how much, and how often.",
    ProbeArea.MOAT:
        "If a competitor set out to build the same thing, what would make it hard for them to match you?",
    ProbeArea.LONG_TERM_VISION:
        "Looking ahead 5\u201310 years, what change would you like your company to create in the industry you're building for?",
    ProbeArea.FOUNDER_FIT:
        "What is your background with this problem, and what do you understand about it that someone new might not?",
}


# A real question, asked properly, is a sentence. Anything shorter than this is a
# label or a fragment, not something a person can answer.
MIN_WORDS = 6

# Models like to prefix a line with the topic when the prompt is full of
# "LABEL: value" lines. Taking the first line blindly turned those prefixes into
# one-word questions like "Traction" or "Status".
_PREFIXES = ("question:", "q:", "next question:", "follow-up:", "followup:")


def _clean(text: str) -> str:
    """Pull the actual question out of whatever the model returned.

    Prefers the first line that is really a question. Returns "" when nothing
    usable came back, so the caller falls back to a written question rather than
    showing the founder a fragment.
    """
    lines = [ln.strip().strip('"').strip() for ln in (text or "").splitlines()]
    lines = [ln for ln in lines if ln]

    candidates = []
    for ln in lines:
        low = ln.lower()
        for p in _PREFIXES:
            if low.startswith(p):
                ln = ln[len(p):].strip().strip('"')
                break
        # A bare "Topic:" prefix on the same line as the question.
        if ":" in ln and "?" not in ln.split(":", 1)[0] and len(ln.split(":", 1)[0].split()) <= 3:
            after = ln.split(":", 1)[1].strip()
            if "?" in after:
                ln = after
        if ln:
            candidates.append(ln)

    questions = [ln for ln in candidates if "?" in ln and len(ln.split()) >= MIN_WORDS]
    if questions:
        return questions[0][:400]

    # No proper question came back. A long statement is still better than a
    # one-word label, but a fragment is not worth showing anyone.
    long_enough = [ln for ln in candidates if len(ln.split()) >= MIN_WORDS]
    return long_enough[0][:400] if long_enough else ""


def _recent(transcript: list[Turn], n: int = 4) -> str:
    lines = []
    for t in transcript[-n:]:
        lines.append(f"Q: {t.question}")
        if t.answer:
            lines.append(f"A: {t.answer}")
    return "\n".join(lines) or "(nothing yet)"


async def ask(
    profile: StartupProfile,
    archetype: str,
    area: ProbeArea,
    is_follow_up: bool,
    transcript: list[Turn],
    suggested_followup: str = "",
    missing: str = "",
    unclear: bool = False,
    gap_fill: bool = False,
    known: str = "",
    established: str = "",
) -> str:
    # A gap fill needs a fresh angle, so never reuse the earlier follow-up wording.
    # The evaluator's suggestion is used only if it is a real question — otherwise
    # we fall through and write one properly.
    if is_follow_up and not gap_fill:
        suggested = _clean(suggested_followup)
        if suggested:
            return suggested

    cfg = ARCHETYPES[archetype]

    if gap_fill:
        # We asked once and got nothing usable. Come back with the plainest
        # possible version and say why we are asking again.
        mode = (
            "You asked about this earlier and did not get enough to work with. Ask again in the "
            "simplest possible words, from a different angle, with a concrete example of an answer "
            "that would help. Make it easy to answer in one sentence. Do not imply they failed to "
            "answer properly."
        )
    elif is_follow_up and unclear:
        # They misread the question. That is a problem with our wording, not their
        # answer, so rephrase rather than pressing the same words harder.
        mode = (
            "Their answer suggests the question was not clear to them. Ask the SAME thing again, "
            "but reworded more plainly and concretely, with a short example of the kind of answer "
            "that would help. Do not imply they avoided anything."
        )
    elif is_follow_up:
        mode = (
            f"Their answer was responsive but light on detail. What would help: {missing or 'something more specific'}. "
            "Ask about the same point again, more specifically, and make clear what kind of detail is useful. "
            "Stay courteous — they may simply not have the information."
        )
    elif known:
        # We already know something here. Ask the sharper version.
        mode = (
            f"Ask a new question about: {AREA_INTENT[area]}.\n"
            f"You ALREADY know this much: {known}\n"
            "Do not ask for what you already know. Ask the next thing down — the narrower, "
            "more specific question that builds on it."
        )
    else:
        mode = f"Ask a new question about: {AREA_INTENT[area]}."

    system = (
        f"You are interviewing a founder about their startup. Your manner: {cfg['voice']}\n\n"
        "You are a business analyst having a conversation, not a form. You have read "
        "everything they have said so far and your question must show it.\n\n"
        "Write exactly ONE question. Rules:\n"
        "- Be specific to THEIR idea. Never ask a question you could ask any startup.\n"
        "  Weak: \"Who is your target customer?\" when they already said college students.\n"
        "  Strong: \"Which college students — first years, final years, or a particular course?\"\n"
        "- Never ask for something they have already told you.\n"
        "- Plain English. No jargon, no startup slang, no sarcasm.\n"
        "- If a business word is unavoidable, explain it in the question itself.\n"
        "  Instead of \"what traction do you have?\", ask \"how many people have used it or "
        "signed up so far?\"\n"
        "- Make it obvious what information would answer it.\n"
        "- Neutral and respectful. Never accuse, challenge or imply they are avoiding something.\n"
        "- Never say \"give me\" or demand numbers. Ask what they have found or measured.\n"
        "- Write ONE COMPLETE SENTENCE ending in a question mark, between 12 and 30 words.\n"
        "  Never a label, a heading, or a fragment.\n"
        "  Too short: \"Traction?\" / \"Status\" / \"Pricing?\" — these are not questions.\n"
        "  Right: \"How many students have signed up or used it so far, even informally?\"\n"
        "- Where it helps, add a short clause saying what an answer might look like.\n"
        "Output the question and NOTHING else. No topic label, no heading, no preamble, "
        "no quotation marks, no bullet points, and no blank line before it."
    )
    prompt = f"""STARTUP: {profile.name} — {profile.oneLiner}
STAGE: {profile.stage} | CUSTOMER: {profile.targetCustomer or 'unspecified'}
INDUSTRY: {profile.industry or 'unspecified'}

WHAT YOU ALREADY KNOW FROM THIS CONVERSATION:
{established or '(nothing yet — this is the first question)'}

RECENT EXCHANGE:
{_recent(transcript)}

{mode}"""

    try:
        text = await complete(prompt, system=system, max_tokens=120, temperature=0.6)
        return _clean(text) or FALLBACK[area]
    except NoAPIKey:
        raise  # misconfiguration must surface, not hide behind a canned question
    except Exception as e:
        log.warning("questioner failed, using fallback for %s: %s", area, e)
        return FALLBACK[area]
