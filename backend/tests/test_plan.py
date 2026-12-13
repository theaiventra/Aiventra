"""
The decisions agent.

The four rules worth guarding, each because the obvious version of it is useless
or dishonest:

  - a priority that does not fit in a week is not a priority
  - "would you use this?" gets a yes from everyone and teaches nothing
  - a pivot without a trigger is a verdict, and premature for most founders
  - naming individual investors is a different product with real legal exposure
"""
import asyncio
import pytest

from app import plan
from app.models import (
    CategoryScore, CompetitiveIntelligence, LiveIntelligence, MarketIntelligence,
    Report, Risk, StartupProfile,
)


def run(coro):
    return asyncio.run(coro)


PROFILE = StartupProfile(
    name="InternMatch", oneLiner="Helps college students find internships",
    industry="education", targetCustomer="final-year students", country="India", stage="idea",
)

REPORT = Report(
    id="r1", profile=PROFILE, createdAt="4 October 2026", overall=4.2,
    headline="Real problem, no evidence yet.",
    scores=[CategoryScore(key="problem", label="The problem", score=3.5, band="3-4",
                          reason="informal chats only",
                          toNextLevel="Several people outside their circle described it unprompted.")],
    risks=[Risk(id="k1", title="Students will not pay", severity="critical",
                description="Pre-revenue audience with no budget.")],
    competitive=CompetitiveIntelligence(researched=True),
    marketResearch=MarketIntelligence(founderEstimate="about 4,000 in my college"),
    live=LiveIntelligence(heat="active", summary="Two funded players."),
)

DECISIONS = {
    "oneThing": "Message ten final-year students outside your course this week.",
    "thisWeek": [
        {"action": "Message ten final-year students outside your own course",
         "why": "Problem score is band 3-4 on informal chats only",
         "timeEstimate": "2 hours", "doneWhen": "Ten replies received"},
        {"action": "Count final-year students in your college from the department lists",
         "why": "Your market estimate has no working behind it",
         "timeEstimate": "An afternoon", "doneWhen": "A number you can explain"},
        {"action": "Try the two funded competitors yourself and write down where they fail",
         "why": "You cannot say where they fall short", "timeEstimate": "3 evenings",
         "doneWhen": "A page of specific failures"},
    ],
    "validate": [
        {"question": "What did you do the last time you looked for an internship?",
         "whyAsk": "Tests whether the problem is real",
         "whatWouldChangeYourMind": "They found one easily through a friend"},
        {"question": "Would you use an app like this?",          # must be filtered
         "whyAsk": "nothing", "whatWouldChangeYourMind": "nothing"},
        {"question": "Would you pay 200 rupees a month for this?",  # must be filtered
         "whyAsk": "nothing", "whatWouldChangeYourMind": "nothing"},
        {"question": "How many applications did you send before you heard back?",
         "whyAsk": "Measures the pain", "whatWouldChangeYourMind": "Under five"},
    ],
    "biggestRisk": {
        "risk": "Students have no money and colleges may not buy",
        "whyFatal": "No payer means no business at any volume.",
        "killCondition": "Ten students say they would not pay anything",
        "cheapestTest": "Ask the next ten students what they last paid for",
    },
}

PATH = {
    "pivots": [
        {"pivot": "Sell to college placement cells instead of students",
         "trigger": "If ten students say they will not pay anything",
         "keeps": "The matching engine", "changes": "The buyer and the pricing",
         "difficulty": "medium"},
    ],
    "pivotNote": "It is too early to pivot. You have not tested the current idea yet.",
    "milestones": [
        {"milestone": "Twenty students have used it", "whyInvestorsCare": "Shows real demand",
         "doneWhen": "Problem score reaches band 5-6"},
    ],
    "readyToRaise": "not_yet",
    "raiseNote": "You are not ready. Nothing has been tested with anyone outside your circle.",
    "applyTo": [
        {"kind": "incubator", "whatKind": "A campus incubator such as your own college's",
         "whatTheyLookFor": "A working demo and some student users",
         "whenReady": "After twenty students have used it"},
    ],
}


def _stub(monkeypatch, decisions=DECISIONS, path=PATH):
    async def fake(prompt, **kw):
        return path if "path forward" in prompt else decisions
    monkeypatch.setattr(plan, "complete_json", fake)


# ---------- actions must be actions ----------

def test_three_priorities_each_with_a_checkable_finish(monkeypatch):
    _stub(monkeypatch)
    out = run(plan.build(PROFILE, REPORT))

    assert len(out.thisWeek) == 3
    assert [p.rank for p in out.thisWeek] == [1, 2, 3]
    for p in out.thisWeek:
        assert p.doneWhen, f"{p.action!r} has no way to know it is finished"
        assert p.timeEstimate


def test_there_is_a_single_most_important_thing(monkeypatch):
    _stub(monkeypatch)
    out = run(plan.build(PROFILE, REPORT))
    assert out.oneThing and len(out.oneThing.split()) >= 5


# ---------- the rule that matters most ----------

def test_leading_questions_are_filtered_out(monkeypatch):
    """"Would you use this?" and "would you pay?" get a yes from everyone. They
    are how a founder convinces themselves of something false."""
    _stub(monkeypatch)
    out = run(plan.build(PROFILE, REPORT))

    asked = [q.question.lower() for q in out.customerQuestions]
    assert not any("would you use" in q for q in asked)
    assert not any("would you pay" in q for q in asked)
    assert len(out.customerQuestions) == 2, "the two real questions should survive"
    assert all(q.whatWouldChangeYourMind for q in out.customerQuestions)


def test_surviving_questions_ask_about_the_past_not_the_hypothetical(monkeypatch):
    _stub(monkeypatch)
    out = run(plan.build(PROFILE, REPORT))
    joined = " ".join(q.question.lower() for q in out.customerQuestions)
    assert "did you" in joined or "how many" in joined


# ---------- risk ----------

def test_the_biggest_risk_carries_a_kill_condition_and_a_cheap_test(monkeypatch):
    _stub(monkeypatch)
    out = run(plan.build(PROFILE, REPORT))
    assert out.biggestRisk.risk
    assert out.biggestRisk.killCondition, "a risk with no observable outcome is just a worry"
    assert out.biggestRisk.cheapestTest


# ---------- pivots are conditional ----------

def test_every_pivot_has_a_trigger(monkeypatch):
    _stub(monkeypatch)
    out = run(plan.build(PROFILE, REPORT))
    assert out.pivots
    for p in out.pivots:
        assert p.trigger, f"{p.pivot!r} is a verdict, not a conditional option"
        assert p.keeps, "it should say what carries over"


def test_it_says_plainly_when_a_pivot_is_premature(monkeypatch):
    _stub(monkeypatch)
    out = run(plan.build(PROFILE, REPORT))
    assert "too early" in out.pivotNote.lower()


# ---------- fundraising ----------

def test_a_founder_who_is_not_ready_is_told_so(monkeypatch):
    _stub(monkeypatch)
    out = run(plan.build(PROFILE, REPORT))
    assert out.readyToRaise == "not_yet"
    assert out.raiseNote
    assert out.milestones and all(m.doneWhen for m in out.milestones)


def test_an_invented_readiness_value_is_not_trusted(monkeypatch):
    _stub(monkeypatch, path={**PATH, "readyToRaise": "absolutely"})
    out = run(plan.build(PROFILE, REPORT))
    assert out.readyToRaise in ("not_yet", "nearly", "yes")


# ---------- institutions, not individuals ----------

def test_it_points_at_types_of_institution_rather_than_named_investors(monkeypatch):
    """Naming a person and characterising how they behave is a different product,
    and one with real personality-rights exposure."""
    _stub(monkeypatch)
    out = run(plan.build(PROFILE, REPORT))

    assert out.applyTo
    for a in out.applyTo:
        assert a.kind in ("incubator", "accelerator", "competition", "grant", "programme")
        assert a.whatTheyLookFor
        assert a.whenReady, "it must say which milestone to hit first"


def test_an_unknown_institution_kind_falls_back_safely(monkeypatch):
    _stub(monkeypatch, path={**PATH, "applyTo": [
        {"kind": "angel syndicate", "whatKind": "Something", "whatTheyLookFor": "x",
         "whenReady": "y"}]})
    out = run(plan.build(PROFILE, REPORT))
    assert out.applyTo[0].kind == "programme"


# ---------- failure ----------

def test_a_broken_model_response_yields_an_empty_plan_not_a_crash(monkeypatch):
    async def broken(prompt, **kw):
        return None
    monkeypatch.setattr(plan, "complete_json", broken)

    out = run(plan.build(PROFILE, REPORT))
    assert out.thisWeek == [] and out.customerQuestions == []
    assert out.readyToRaise == "not_yet"


def test_the_report_context_includes_what_the_other_agents_found():
    """The decisions agent is only useful because it reads the rest."""
    ctx = plan._ctx(PROFILE, REPORT)
    assert "band 3-4" in ctx, "the rubric band should reach the decision call"
    assert "to improve:" in ctx, "the ladder rung should reach it too"
    assert "Students will not pay" in ctx
    assert "about 4,000 in my college" in ctx
    assert "Two funded players" in ctx


def test_preserves_priorities_if_path_call_fails(monkeypatch):
    async def fail_path(ctx, bands):
        raise RuntimeError("temporary outage")

    async def good_decisions(ctx):
        return DECISIONS

    monkeypatch.setattr(plan, "_path", fail_path)
    monkeypatch.setattr(plan, "_decisions", good_decisions)
    out = run(plan.build(PROFILE, REPORT))
    assert out.oneThing == DECISIONS["oneThing"]
    assert len(out.thisWeek) == 3
    assert out.readinessAssessed is False


def test_preserves_path_if_priorities_call_fails(monkeypatch):
    async def fail_decisions(ctx):
        raise RuntimeError("temporary outage")

    async def good_path(ctx, bands):
        return PATH

    monkeypatch.setattr(plan, "_decisions", fail_decisions)
    monkeypatch.setattr(plan, "_path", good_path)
    out = run(plan.build(PROFILE, REPORT))
    assert not out.thisWeek
    assert out.milestones
    assert out.readinessAssessed is True
