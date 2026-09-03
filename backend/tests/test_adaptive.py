"""
The interview should feel like an analyst who listened, not a form.

These tests pin the behaviour that makes that true: information the founder
volunteers is never asked for again, what they said shapes the next question,
and an honest "I don't know" is never re-asked.
"""
import pytest

from app import engine
from app.models import AreaState, ProbeArea, Verdict


def checklist(depth: str = "full"):
    return engine.fresh_checklist(depth)


def state(cl, area: ProbeArea) -> AreaState:
    return next(c for c in cl if c.area is area)


# ---------- volunteered information ----------

def test_information_given_while_answering_something_else_is_not_asked_again():
    """A founder describing their customer often names their price in the same
    breath. Asking for it later is what makes this feel like a form."""
    cl = checklist()
    cl = engine.record_answer(cl, ProbeArea.CUSTOMER_SPECIFICITY, Verdict.ANSWERED)
    cl = engine.record_volunteered(
        cl, [ProbeArea.BUSINESS_MODEL], "charges students 200 rupees a month"
    )

    bm = state(cl, ProbeArea.BUSINESS_MODEL)
    assert bm.verdict is Verdict.ANSWERED
    assert bm.volunteered is True
    assert "200" in bm.known

    # and the walk skips it while unasked areas remain
    move = engine.decide_next(cl, "seed_vc", 2, 22, depth="full")
    assert move.area is not ProbeArea.BUSINESS_MODEL


def test_a_volunteered_area_is_confirmed_later_if_budget_remains():
    """A passing mention is weaker than a direct answer. When everything else is
    done and turns remain, come back to it rather than shipping a hollow section."""
    cl = checklist("quick")
    for c in cl:
        if c.area is not ProbeArea.BUSINESS_MODEL:
            cl = engine.record_answer(cl, c.area, Verdict.ANSWERED)
    cl = engine.record_volunteered(cl, [ProbeArea.BUSINESS_MODEL], "subscription")

    move = engine.decide_next(cl, "seed_vc", 6, 13, depth="quick")
    assert move.action == "ask_new"
    assert move.area is ProbeArea.BUSINESS_MODEL


def test_confirmation_is_skipped_when_the_interview_has_run_its_length():
    cl = checklist("quick")
    for c in cl:
        if c.area is not ProbeArea.BUSINESS_MODEL:
            cl = engine.record_answer(cl, c.area, Verdict.ANSWERED)
    cl = engine.record_volunteered(cl, [ProbeArea.BUSINESS_MODEL], "subscription")

    move = engine.decide_next(cl, "seed_vc", 13, 13, depth="quick")
    assert move.action == "end", "turn budget must still win — do not over-question"


def test_volunteering_never_overwrites_a_real_answer():
    """An evaluator verdict is better evidence than a passing mention."""
    cl = checklist()
    cl = engine.record_answer(cl, ProbeArea.TRACTION, Verdict.NOT_RESEARCHED)
    cl = engine.record_volunteered(cl, [ProbeArea.TRACTION], "loads of interest")

    tr = state(cl, ProbeArea.TRACTION)
    assert tr.verdict is Verdict.NOT_RESEARCHED
    assert tr.volunteered is False


# ---------- what we know shapes the next question ----------

def test_what_the_founder_said_is_carried_forward():
    cl = checklist()
    cl = engine.record_known(cl, ProbeArea.CUSTOMER_SPECIFICITY, "final-year students in Chennai")

    assert engine.known_for(cl, ProbeArea.CUSTOMER_SPECIFICITY) == "final-year students in Chennai"
    brief = engine.established(cl)
    assert "final-year students in Chennai" in brief
    assert "Who it is for" in brief, "the briefing uses plain labels, not enum names"


def test_the_briefing_is_empty_before_anything_is_known():
    assert engine.established(checklist()) == ""


def test_known_facts_do_not_overwrite_earlier_ones():
    cl = checklist()
    cl = engine.record_known(cl, ProbeArea.TRACTION, "40 sign-ups")
    cl = engine.record_known(cl, ProbeArea.TRACTION, "some interest")
    assert engine.known_for(cl, ProbeArea.TRACTION) == "40 sign-ups"


def test_recording_nothing_changes_nothing():
    cl = checklist()
    assert engine.record_known(cl, ProbeArea.TRACTION, "") is cl


# ---------- honest ignorance ----------

def test_i_have_not_researched_that_is_never_asked_again():
    cl = checklist()
    cl = engine.record_answer(cl, ProbeArea.TRACTION, Verdict.NOT_RESEARCHED)

    assert engine.has_usable_answer(state(cl, ProbeArea.TRACTION)) is True
    assert ProbeArea.TRACTION not in engine.gaps(cl)

    for _ in range(6):
        move = engine.decide_next(cl, "seed_vc", 3, 22, current_area=ProbeArea.TRACTION)
        assert move.area is not ProbeArea.TRACTION


# ---------- the state machine is unchanged where it matters ----------

def test_a_vague_answer_still_produces_a_follow_up():
    cl = checklist()
    cl = engine.record_answer(cl, ProbeArea.PROBLEM_EVIDENCE, Verdict.PARTIAL,
                              missing="no numbers")
    move = engine.decide_next(cl, "seed_vc", 1, 22, current_area=ProbeArea.PROBLEM_EVIDENCE)
    assert move.action == "follow_up"
    assert move.area is ProbeArea.PROBLEM_EVIDENCE


def test_none_of_this_mutates_the_caller_s_checklist():
    """The server is stateless; the client owns the checklist. Mutating it here
    would be rule 1 wearing a different hat."""
    cl = checklist()
    before = [c.model_copy(deep=True) for c in cl]
    engine.record_known(cl, ProbeArea.TRACTION, "40 sign-ups")
    engine.record_volunteered(cl, [ProbeArea.MOAT], "data advantage")
    assert [c.model_dump() for c in cl] == [c.model_dump() for c in before]
