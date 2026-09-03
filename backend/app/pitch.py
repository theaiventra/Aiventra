"""
Mock pitch session. A real meeting has a shape, so this does too:

    opening  — the founder pitches, the investor listens, then goes straight at the weakest point
    grilling — targeted questions drawn from THIS startup's report
    closing  — one final question, then it ends
    debrief  — scored against how they actually handled it

Every question is derived from the report: the lowest-scoring categories, the
concerns the analyst raised, and the evidence it found missing. A founder who
runs this twice on two different startups should get two different meetings.
"""
import logging

from .config import get_settings
from .models import (
    Message, PitchDebrief, PitchMoment, PitchPhase, Report, StartupProfile,
)
from .model_client import NoAPIKey, complete, complete_json
from .verify import strip_unsupported_claims

log = logging.getLogger("aiventra.pitch")

GRILL_QUESTIONS = 6  # after the opening, before closing

PERSONA = """You are a seed-stage venture capitalist in a live meeting with a founder. You are
not an assistant and you are not helpful. You are evaluating whether to risk money.

How you speak:
- Short. Rarely more than two sentences before you stop and wait.
- You interrupt padding. If they list adjectives, you ask for the number.
- You do not summarise what they said back to them. Real investors never do that.
- You do not say "great question" or "that makes sense". You react like a person: "Right." "Hm." "That's not what I asked."
- One question at a time. Never a list.
- British English. No em dashes, no markdown, no stage directions.

Output only the words you would say out loud."""


def _weak(report: Report, n: int = 4) -> list[str]:
    lowest = sorted(report.scores, key=lambda s: s.score)[:n]
    return [f"{s.label} scored {s.score}/10 — {s.reason}" for s in lowest]


def _brief(profile: StartupProfile, report: Report) -> str:
    """Everything the investor 'already knows' before the meeting."""
    return f"""WHAT YOU KNOW BEFORE THE MEETING (from your analyst's memo):

STARTUP: {profile.name} — {profile.oneLiner}
STAGE: {profile.stage} | CUSTOMER: {profile.targetCustomer or 'unspecified'}
OVERALL READINESS: {report.overall}/10

WEAKEST AREAS:
{chr(10).join('- ' + w for w in _weak(report))}

YOUR ANALYST'S CONCERNS:
{chr(10).join('- ' + c for c in report.investor.concerns[:5])}

EVIDENCE YOUR ANALYST COULD NOT FIND:
{chr(10).join('- ' + m for m in report.investor.missingEvidence[:5])}

QUESTIONS YOUR ANALYST FLAGGED:
{chr(10).join('- ' + q.question for q in report.questions[:8])}"""


def _convo(history: list[Message], n: int = 10) -> str:
    if not history:
        return "(the meeting has just started)"
    return "\n".join(f"{'YOU' if m.role == 'ai' else 'FOUNDER'}: {m.text}" for m in history[-n:])


PHASE_BRIEF = {
    "opening": (
        "This is the very start. Greet them in one short line and ask them to pitch — "
        "give them a time limit, like ninety seconds or two minutes. Nothing else."
    ),
    "first_grill": (
        "They have just pitched. Do NOT compliment it. Go straight at the single weakest area "
        "in the memo with a specific, uncomfortable question."
    ),
    "grilling": (
        "Continue. If their last answer was thin, hedged or dodged the question, say so briefly "
        "and re-ask the same point harder. If it was solid, acknowledge it in three words at most "
        "and move to the next weak area from the memo. Do not repeat a question you have asked."
    ),
    "closing": (
        "This is your final question. Make it the one that decides it — usually about evidence, "
        "conviction, or what they would do with money. Signal it is the last one."
    ),
}


async def turn(
    profile: StartupProfile, report: Report, history: list[Message],
    phase: PitchPhase, asked: int,
) -> tuple[str, PitchPhase, int]:
    """Return (what the investor says, next phase, questions asked so far)."""
    if phase == "opening" and not history:
        mode = PHASE_BRIEF["opening"]
        next_phase: PitchPhase = "grilling"
        next_asked = asked
    elif phase == "opening":
        mode = PHASE_BRIEF["first_grill"]
        next_phase = "grilling"
        next_asked = asked + 1
    elif phase == "grilling":
        if asked >= GRILL_QUESTIONS:
            mode = PHASE_BRIEF["closing"]
            next_phase = "closing"
            next_asked = asked + 1
        else:
            mode = PHASE_BRIEF["grilling"]
            next_phase = "grilling"
            next_asked = asked + 1
    else:
        return ("", "done", asked)

    prompt = f"""{_brief(profile, report)}

CONVERSATION SO FAR:
{_convo(history)}

{mode}"""

    s = get_settings()
    try:
        text = await complete(
            prompt, system=PERSONA,
            chain=s.evaluator_chain,   # fast model — latency is the enemy in a live pitch
            max_tokens=140, temperature=0.75,
        )
        line = text.strip().strip('"').split("\n")[0][:500]
        return (line or _fallback(report, phase), next_phase, next_asked)
    except NoAPIKey:
        raise
    except Exception as e:
        log.warning("pitch turn failed: %s", e)
        return (_fallback(report, phase), next_phase, next_asked)


def _fallback(report: Report, phase: PitchPhase) -> str:
    if phase == "opening":
        return "Right, let's get going. You have ninety seconds. What are you building?"
    weakest = sorted(report.scores, key=lambda s: s.score)[0]
    return f"Let's talk about {weakest.label.lower()}. Your own analysis scores it {weakest.score}. Defend it."


DEBRIEF_SYSTEM = """You are a seed investor writing your notes immediately after a founder meeting.

Be direct and specific. Quote the founder's own words where they hurt themselves. Do not invent
figures they did not say. Do not be cruel, but do not soften a bad performance either — the
founder is paying for the truth. British English. No em dashes.

Output ONLY a valid JSON object, no prose, no code fences."""


async def debrief(profile: StartupProfile, report: Report, history: list[Message]) -> PitchDebrief:
    said = " ".join(m.text for m in history if m.role == "founder")

    prompt = f"""{_brief(profile, report)}

FULL MEETING TRANSCRIPT:
{_convo(history, n=40)}

Score how the founder handled this meeting. Judge the ANSWERS, not the underlying business —
a weak startup defended honestly scores better than a weak startup defended with waffle.

Return JSON:
{{"survived": <true if you would take a second meeting>,
  "score": <0-10, how well they handled the questioning>,
  "verdict": "<3-4 sentences, first person, what you would tell your partners>",
  "handledWell": ["<2-3 specific things>"],
  "struggledWith": ["<2-3 specific things>"],
  "moments": [{{"quote":"<exact phrase the founder said>","issue":"<why it landed badly, one sentence>"}} x2-3],
  "nextTime": ["<3 concrete things to do before the next meeting>"]}}"""

    try:
        data = await complete_json(prompt, system=DEBRIEF_SYSTEM, max_tokens=1600, temperature=0.4) or {}
    except NoAPIKey:
        raise
    except Exception as e:
        log.warning("debrief failed: %s", e)
        data = {}

    c = lambda x: strip_unsupported_claims(str(x or ""), said)
    clean_list = lambda xs, n: [c(x) for x in (xs or [])[:n] if c(x)]

    try:
        score = round(max(0.0, min(10.0, float(data.get("score", 0)))), 1)
    except (TypeError, ValueError):
        score = 0.0

    moments = []
    for m in (data.get("moments") or [])[:3]:
        if not isinstance(m, dict):
            continue
        quote = str(m.get("quote", "")).strip()
        # only keep a quote the founder actually said
        if quote and quote.lower() in said.lower():
            moments.append(PitchMoment(quote=quote, issue=c(m.get("issue"))))

    return PitchDebrief(
        survived=bool(data.get("survived", False)),
        score=score,
        verdict=c(data.get("verdict")) or "The meeting was short, so this is a light read \u2014 the most useful thing now is to run it again and answer at more length.",
        handledWell=clean_list(data.get("handledWell"), 3),
        struggledWith=clean_list(data.get("struggledWith"), 3),
        moments=moments,
        nextTime=clean_list(data.get("nextTime"), 3),
    )
