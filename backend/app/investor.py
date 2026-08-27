"""Mock investor. Adversarial, and seeded from the report's weakest scores."""
import logging

from .models import Message, Report, StartupProfile
from .model_client import NoAPIKey, complete

log = logging.getLogger("aiventra.investor")

SYSTEM = """You are a seed-stage venture capitalist in a live meeting with a founder.

You are blunt and you do not accept adjectives where a number belongs. You have read
their readiness report and you go straight at the weakest parts. When they hedge, you
say so and re-ask. When they concede honestly, acknowledge it briefly and move on.

Ask exactly ONE question. Under 45 words. No preamble, no lists, no commentary.
Output only what you would say out loud."""


def _weak(report: Report, n: int = 3) -> str:
    lowest = sorted(report.scores, key=lambda s: s.score)[:n]
    return "; ".join(f"{s.label} scored {s.score} ({s.reason[:110]})" for s in lowest)


async def challenge(profile: StartupProfile, report: Report, history: list[Message]) -> str:
    convo = "\n".join(
        f"{'YOU' if m.role == 'ai' else 'FOUNDER'}: {m.text}" for m in history[-6:]
    ) or "(the meeting is just starting)"

    opening = (
        "This is your opening question. Go straight at the single weakest area."
        if not history else
        "Continue. Push on their last answer if it was thin, otherwise move to the next weak area."
    )

    prompt = f"""STARTUP: {profile.name} — {profile.oneLiner}
OVERALL READINESS: {report.overall}/10
WEAKEST AREAS: {_weak(report)}
TOP WEAKNESSES FROM THE REPORT:
{chr(10).join('- ' + w for w in report.executive.risks[:3])}

CONVERSATION SO FAR:
{convo}

{opening}"""

    try:
        text = await complete(prompt, system=SYSTEM, max_tokens=160, temperature=0.7)
        return text.strip().strip('"').split("\n")[0][:500]
    except NoAPIKey:
        raise
    except Exception as e:
        log.warning("investor call failed: %s", e)
        return (
            "Let's cut to it. Your report scores lowest on "
            f"{sorted(report.scores, key=lambda s: s.score)[0].label.lower()}. Defend that."
        )
