"""
The three interview areas added for the screening checklist.

Ten checklist questions were about things the interview never raised. These
areas raise them. What these tests pin:
  - three areas, not ten: the interview grows by as little as possible
  - their first question is written, never left to a model, so every point the
    checklist needs is asked every time
  - they come after the fifteen areas about the business, and before any of
    those is gone back to for more depth
  - the longest interview is no longer than it was
"""
import asyncio

import pytest

from app import engine, questioner
from app.models import (
    ARCHETYPES, AREA_HINTS, AREA_INTENT, AREA_LABELS, CHECKLIST_AREAS, DEPTH_CONFIG,
    QUICK_AREAS, ProbeArea, StartupProfile, Verdict,
)

PROFILE = StartupProfile(name="InternMatch", oneLiner="Helps college students find internships")
NEW = [ProbeArea.COMPANY_SETUP, ProbeArea.FUNDING, ProbeArea.NEXT_STEPS]


def test_there_are_exactly_three_and_each_is_fully_described():
    assert CHECKLIST_AREAS == NEW
    for a in NEW:
        assert AREA_LABELS[a] and AREA_INTENT[a] and AREA_HINTS[a]
        assert questioner.FALLBACK[a].endswith(("?", "fit."))
        assert len(questioner.FALLBACK_OPTIONS[a]) >= 4


def test_the_quick_overview_is_not_made_longer():
    assert not set(NEW) & set(QUICK_AREAS)
    assert len(engine.fresh_checklist("quick")) == 6


def test_the_longest_interview_is_no_longer_than_before():
    assert DEPTH_CONFIG["full"]["max_turns"] == 36


@pytest.mark.parametrize("archetype", list(ARCHETYPES))
def test_they_are_asked_last_in_every_archetype(archetype):
    priority = ARCHETYPES[archetype]["priority"]
    assert priority[-3:] == NEW
    assert len(priority) == len(set(priority)) == len(list(ProbeArea))


def test_they_are_asked_before_any_area_is_deepened():
    """Once the fifteen have an answer, the next move is the first new area, not
    a second question on something already covered."""
    cl = engine.fresh_checklist()
    for a in ProbeArea:
        if a not in NEW:
            cl = engine.record_answer(cl, a, Verdict.ANSWERED)
    asked = []
    for turn in range(15, 18):
        move = engine.decide_next(cl, "seed_vc", turn, 36)
        assert move.action == "ask_new"
        asked.append(move.area)
        cl = engine.record_answer(cl, move.area, Verdict.ANSWERED)
    assert asked == NEW
    assert engine.is_sufficient(cl)


@pytest.mark.parametrize("area", NEW)
def test_the_first_question_is_written_and_never_calls_the_model(area, monkeypatch):
    async def must_not_run(*a, **k):
        raise AssertionError("the model was called for a written question")
    monkeypatch.setattr(questioner, "complete_json", must_not_run)

    ask = asyncio.run(questioner.ask(PROFILE, "seed_vc", area, False, []))
    assert ask.question == questioner.FALLBACK[area]
    assert ask.multi is True, "several of these can be true at once"
    assert ask.options[-1] == questioner.FREEFORM
    assert questioner.CONCEDE not in ask.options, "each list carries its own honest option"
    assert not any(ch.isdigit() for o in ask.options for ch in o), "an option may never carry a figure"


def test_the_written_questions_name_every_point_the_checklist_needs():
    setup = questioner.FALLBACK[ProbeArea.COMPANY_SETUP].lower()
    assert all(w in setup for w in ("full time", "registered", "ownership split", "mentor"))
    money = questioner.FALLBACK[ProbeArea.FUNDING].lower()
    assert all(w in money for w in ("months", "new funding", "incubator"))
    plan = questioner.FALLBACK[ProbeArea.NEXT_STEPS].lower()
    assert all(w in plan for w in ("milestones", "risk", "feedback"))


def test_a_follow_up_on_them_still_goes_to_the_model(monkeypatch):
    seen = []

    async def fake(prompt, **k):
        seen.append(prompt)
        return {"question": "Who is your mentor, and what have they helped you with so far?",
                "options": ["A professor at my college", "A founder I know"], "multi": False}
    monkeypatch.setattr(questioner, "complete_json", fake)

    ask = asyncio.run(questioner.ask(PROFILE, "seed_vc", ProbeArea.COMPANY_SETUP, True, [],
                                     missing="who the mentor is"))
    assert seen, "a follow-up should be written against what the founder said"
    assert "mentor" in ask.question


def test_a_returning_founder_is_asked_what_changed_not_the_whole_list_again(monkeypatch):
    called = []

    async def fake(prompt, **k):
        called.append(prompt)
        return {"question": "Last time the company was not registered; is that still the case today?",
                "options": ["Still the same", "It is registered now"], "multi": False}
    monkeypatch.setattr(questioner, "complete_json", fake)

    asyncio.run(questioner.ask(PROFILE, "seed_vc", ProbeArea.COMPANY_SETUP, False, [],
                               known="last time: not registered, solo", remembered="..."))
    assert called
