"""Writes the next question in the archetype's voice. Phrasing only — the engine
has already decided which area to ask about and whether this is a follow-up."""
import logging

from .models import AREA_INTENT, ARCHETYPES, ProbeArea, StartupProfile, Turn
from .model_client import NoAPIKey, complete

log = logging.getLogger("aiventra.questioner")

FALLBACK: dict[ProbeArea, str] = {
    ProbeArea.PROBLEM_EVIDENCE: "What problem are you solving, and how do you know it is real?",
    ProbeArea.CUSTOMER_SPECIFICITY: "Describe one specific person who would use this next week.",
    ProbeArea.WHY_NOW: "Why does this need to exist now rather than three years ago?",
    ProbeArea.FREE_SUBSTITUTE: "Why would someone pay for this instead of using a free tool or doing nothing?",
    ProbeArea.TRACTION: "What traction do you have? Give me numbers.",
    ProbeArea.BUSINESS_MODEL: "Who pays, how much, and how often?",
    ProbeArea.MOAT: "What stops a competitor copying this next week?",
    ProbeArea.FOUNDER_FIT: "Why you? What do you know that others building this would not?",
}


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
) -> str:
    if is_follow_up and suggested_followup.strip():
        return suggested_followup.strip()

    cfg = ARCHETYPES[archetype]
    mode = (
        f"They just gave a weak answer. What was missing: {missing or 'specifics'}. "
        "Re-ask the SAME point harder and more specifically. Do not move on."
        if is_follow_up
        else f"Ask a new question probing: {AREA_INTENT[area]}."
    )
    system = (
        f"You are conducting a startup interview. Your persona: {cfg['voice']}\n"
        "Ask exactly ONE question. No preamble, no commentary, no lists. "
        "Under 35 words. Output only the question itself."
    )
    prompt = f"""STARTUP: {profile.name} — {profile.oneLiner}
STAGE: {profile.stage} | CUSTOMER: {profile.targetCustomer or 'unspecified'}

RECENT EXCHANGE:
{_recent(transcript)}

{mode}"""

    try:
        text = await complete(prompt, system=system, max_tokens=120, temperature=0.6)
        return text.strip().strip('"').split("\n")[0][:400] or FALLBACK[area]
    except NoAPIKey:
        raise  # misconfiguration must surface, not hide behind a canned question
    except Exception as e:
        log.warning("questioner failed, using fallback for %s: %s", area, e)
        return FALLBACK[area]
