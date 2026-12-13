"""
The decisions agent.

Every other agent produces observations. This one produces decisions, which is
what a founder actually came for. It runs last, because it reads what the others
found: the scores and their rubric bands, the areas the founder could not answer,
the risks, the competitive gaps, the market comparison and the sector signals.

    everything the other agents found
                   ↓
    what to do this week  ·  what to ask customers  ·  the one risk that kills it
    the pivot IF a condition is met  ·  what must be true before raising
    where to apply, from criteria the institution published itself
                   ↓
    decisions

Four rules it is strict about, each because the obvious version is useless:

  - **A priority must fit in a week.** "Find product-market fit" is not an
    action. "Message ten final-year students from a course that is not yours" is.
  - **A validation question must not be leading.** "Would you use this?" gets a
    yes from everyone and tells you nothing. Questions here ask about what
    someone already does, not what they would hypothetically like.
  - **A pivot is conditional, never a verdict.** A founder with no evidence yet
    should not be told to pivot; they should be told what result would mean they
    must. So every pivot carries the trigger that would make it right.
  - **Where to apply, not who to pitch.** Institutions publish their own
    criteria and deadlines. Naming individual investors and characterising them
    is a different thing entirely, and not one this product does.
"""
import asyncio
import logging
from typing import Any, Optional

from . import rubric
from .models import (
    ApplicationTarget, BiggestRisk, DecisionPlan, PivotOption, RaiseMilestone,
    Priority, Report, StartupProfile, ValidationQuestion,
)
from .model_client import complete_json

log = logging.getLogger("aiventra.plan")

SYSTEM = """You are a startup advisor writing the decisions section. The founder has read the
analysis; now they need to know what to do on Monday.

Absolute rules:
- Every action must be something ONE person could finish inside a week with no money.
  If it needs a budget, a hire or three months, it does not belong in this week.
- Never write an instruction that cannot be checked. "Validate the problem" is not an
  action. "Message ten final-year students outside your own course and ask what they did
  last time they looked for an internship" is.
- Never invent a figure about this business. You may suggest a target to aim for, clearly
  framed as a target.
- Validation questions must ask what someone ALREADY DOES, never what they would like or
  would use. "Would you pay for this?" is worthless and must never appear.
- Be direct. A founder who is not ready to raise should be told so plainly.
- British English. No em dashes.
Output ONLY a valid JSON object. No prose, no code fences."""


def _ctx(profile: StartupProfile, report: Report) -> str:
    """Everything the other agents found, condensed for the decision call."""
    scores = "\n".join(
        f"- {s.label}: {s.score} (band {s.band or '?'}) — {s.reason}"
        f"{' | to improve: ' + s.toNextLevel if s.toNextLevel else ''}"
        for s in report.scores
    )
    risks = "\n".join(f"- [{r.severity}] {r.title}: {r.description}" for r in report.risks[:5])
    gaps = "\n".join(f"- {g.gap} ({g.confidence})" for g in report.competitive.gaps[:4])
    comps = ", ".join(c.name for c in report.competitors[:6]) or "none identified"
    mr = report.marketResearch
    live = report.live

    return f"""THE STARTUP
{profile.name} — {profile.oneLiner}
Stage: {profile.stage} | Customer: {profile.targetCustomer or 'unspecified'}
Industry: {profile.industry or 'unspecified'} | Country: {profile.country or 'India'}
Preparing for: {profile.team or 'not stated'}

OVERALL READINESS: {report.overall}/10
{report.headline}

SCORES AND WHAT WOULD RAISE EACH
{scores}

TOP RISKS ALREADY IDENTIFIED
{risks or '- none recorded'}

COMPETITION
Up against: {comps}
Market gaps found:
{gaps or '- none recorded'}

MARKET SIZE
Their own estimate: {mr.founderEstimate or 'they had not worked it out'}
How it compares: {mr.verdict} — {mr.gap or 'not assessed'}
Cheapest way to firm it up: {mr.whatToCount or 'not suggested'}

THE SECTOR RIGHT NOW
Heat: {live.heat}. {live.summary or 'No live research available.'}
{live.whatThisMeans}"""


async def _decisions(ctx: str) -> dict:
    return await complete_json(
        f"""{ctx}

Write the decisions for this week.

Return JSON:
{{"oneThing":"<if they do only ONE thing, this is it. One sentence, specific, this week.>",
  "thisWeek":[{{
    "action":"<what to actually do. Specific enough to start today.>",
    "why":"<one sentence tied to a score or a gap above>",
    "timeEstimate":"<e.g. 2 hours, an afternoon, 3 evenings>",
    "doneWhen":"<how they know it is finished — a checkable condition>"
  }} x3],
  "validate":[{{
    "question":"<the exact words to ask a potential customer>",
    "whyAsk":"<which assumption this tests>",
    "whatWouldChangeYourMind":"<the answer that would mean you are wrong>"
  }} x4-5],
  "biggestRisk":{{
    "risk":"<the ONE thing most likely to kill this, in plain words>",
    "whyFatal":"<2 sentences on how it actually ends the business>",
    "killCondition":"<the specific observable result that would prove it fatal>",
    "cheapestTest":"<how to find out this week, for nothing>"
  }}}}

The validate questions are the most important part. Each must ask about what the person has
ALREADY done or currently does. Never ask whether they would use or pay for something.""",
        system=SYSTEM, max_tokens=2600, temperature=0.35,
    ) or {}


async def _path(ctx: str, bands: str) -> dict:
    return await complete_json(
        f"""{ctx}

RUBRIC BANDS, so milestones can be anchored to something real:
{bands}

Write the path forward.

Return JSON:
{{"pivots":[{{
    "pivot":"<the different version of this business>",
    "trigger":"<the specific result that would mean they SHOULD do this>",
    "keeps":"<what carries over from what they have built>",
    "changes":"<what would have to change>",
    "difficulty":"low|medium|high"
  }} x2-3],
  "pivotNote":"<one sentence: whether a pivot is warranted YET, honestly>",
  "milestones":[{{
    "milestone":"<what must be true>",
    "whyInvestorsCare":"<one sentence>",
    "doneWhen":"<a checkable condition, tied to a rubric band where it fits>"
  }} x4-5],
  "readyToRaise":"<one of: not_yet | nearly | yes>",
  "raiseNote":"<2-3 sentences. If they are not ready, say so plainly and say what is missing.>",
  "applyTo":[{{
    "kind":"incubator|accelerator|competition|grant|programme",
    "whatKind":"<the TYPE of place, e.g. a campus incubator, a university IIC, a sector accelerator>",
    "whatTheyLookFor":"<what this type of place typically requires>",
    "whenReady":"<which milestone above they should hit first>"
  }} x3]}}

For pivots: do NOT tell them to pivot. Give the condition under which each pivot becomes the
right answer, and be honest in pivotNote if it is far too early to be discussing it.

For applyTo: describe TYPES of institution and what they look for. Do not name individual
investors or characterise any named person.""",
        system=SYSTEM, max_tokens=2800, temperature=0.35,
    ) or {}


_DIFF = ("low", "medium", "high")
_READY = ("not_yet", "nearly", "yes")
_KINDS = ("incubator", "accelerator", "competition", "grant", "programme")

# The obvious-but-useless question. If the model writes one of these, drop it.
_LEADING = ("would you use", "would you pay", "do you like", "would you be interested",
            "does this sound", "would you want", "is this a good idea")


def _pick(v, allowed, default):
    return v if v in allowed else default


def _clean(v: Any, limit: int = 400) -> str:
    return " ".join(str(v or "").split())[:limit]


async def build(profile: StartupProfile, report: Report) -> DecisionPlan:
    ctx = _ctx(profile, report)
    bands = rubric.all_as_prompt()

    decisions, path = await asyncio.gather(
        _decisions(ctx), _path(ctx, bands), return_exceptions=True)
    # The two calls are independent: retain whichever analysis succeeded.
    if isinstance(decisions, asyncio.CancelledError) or isinstance(path, asyncio.CancelledError):
        raise asyncio.CancelledError()
    if not isinstance(decisions, dict):
        log.warning("decision priorities unavailable")
        decisions = {}
    if not isinstance(path, dict):
        log.warning("decision path unavailable")
        path = {}

    this_week = [
        Priority(rank=i + 1, action=_clean(p.get("action")), why=_clean(p.get("why"), 300),
                 timeEstimate=_clean(p.get("timeEstimate"), 60),
                 doneWhen=_clean(p.get("doneWhen"), 300))
        for i, p in enumerate((decisions.get("thisWeek") or [])[:3])
        if isinstance(p, dict) and _clean(p.get("action"))
    ]

    # A leading question gets a yes from everyone and teaches the founder nothing.
    validate: list[ValidationQuestion] = []
    for q in (decisions.get("validate") or [])[:6]:
        if not isinstance(q, dict):
            continue
        text = _clean(q.get("question"), 300)
        if not text or any(bad in text.lower() for bad in _LEADING):
            continue
        validate.append(ValidationQuestion(
            question=text, whyAsk=_clean(q.get("whyAsk"), 240),
            whatWouldChangeYourMind=_clean(q.get("whatWouldChangeYourMind"), 240)))

    br = decisions.get("biggestRisk") or {}
    biggest = BiggestRisk(
        risk=_clean(br.get("risk"), 200), whyFatal=_clean(br.get("whyFatal")),
        killCondition=_clean(br.get("killCondition"), 300),
        cheapestTest=_clean(br.get("cheapestTest"), 300),
    ) if _clean(br.get("risk")) else BiggestRisk()

    pivots = [
        PivotOption(rank=i + 1, pivot=_clean(p.get("pivot"), 240),
                    trigger=_clean(p.get("trigger"), 300),
                    keeps=_clean(p.get("keeps"), 240),
                    changes=_clean(p.get("changes"), 240),
                    difficulty=_pick(p.get("difficulty"), _DIFF, "medium"))
        for i, p in enumerate((path.get("pivots") or [])[:3])
        if isinstance(p, dict) and _clean(p.get("pivot"))
    ]

    milestones = [
        RaiseMilestone(order=i + 1, milestone=_clean(m.get("milestone"), 240),
                  whyInvestorsCare=_clean(m.get("whyInvestorsCare"), 240),
                  doneWhen=_clean(m.get("doneWhen"), 300))
        for i, m in enumerate((path.get("milestones") or [])[:5])
        if isinstance(m, dict) and _clean(m.get("milestone"))
    ]

    apply_to = [
        ApplicationTarget(kind=_pick(a.get("kind"), _KINDS, "programme"),
                          whatKind=_clean(a.get("whatKind"), 160),
                          whatTheyLookFor=_clean(a.get("whatTheyLookFor"), 300),
                          whenReady=_clean(a.get("whenReady"), 240))
        for a in (path.get("applyTo") or [])[:4]
        if isinstance(a, dict) and _clean(a.get("whatKind"))
    ]

    return DecisionPlan(
        oneThing=_clean(decisions.get("oneThing"), 300),
        thisWeek=this_week,
        customerQuestions=validate[:5],
        biggestRisk=biggest,
        pivots=pivots,
        pivotNote=_clean(path.get("pivotNote"), 300),
        milestones=milestones,
        readyToRaise=_pick(path.get("readyToRaise"), _READY, "not_yet"),
        readinessAssessed=path.get("readyToRaise") in _READY,
        raiseNote=_clean(path.get("raiseNote"), 600),
        applyTo=apply_to,
    )
