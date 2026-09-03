"""Behavioural rules of the interview. No API keys required, no network."""
import pytest

from app.engine import (
    Move, decide_next, fresh_checklist, is_resolved, max_followups_for,
    record_answer, weakest_areas, progress,
)
from app.models import ProbeArea, Verdict

MAX_TURNS = 22


def area_state(checklist, area):
    return next(c for c in checklist if c.area == area)


def test_fresh_checklist_has_every_area():
    cl = fresh_checklist()
    assert len(cl) == len(list(ProbeArea)) == 9
    assert {c.area for c in cl} == set(ProbeArea)
    assert all(c.verdict is None and c.probeCount == 0 for c in cl)


def test_record_answer_does_not_mutate_input():
    cl = fresh_checklist()
    out = record_answer(cl, ProbeArea.MOAT, Verdict.VAGUE, missing="no moat named")
    assert area_state(cl, ProbeArea.MOAT).verdict is None
    assert area_state(out, ProbeArea.MOAT).verdict == Verdict.VAGUE


def test_vague_answer_triggers_follow_up_on_same_area():
    cl = fresh_checklist()
    cl = record_answer(cl, ProbeArea.TRACTION, Verdict.VAGUE)
    move = decide_next(cl, "seed_vc", 1, MAX_TURNS, current_area=ProbeArea.TRACTION)
    assert move == Move("follow_up", ProbeArea.TRACTION)


def test_two_vague_answers_then_advance():
    """seed_vc allows 2 follow-ups. The third encounter must move on."""
    cl = fresh_checklist()
    area = ProbeArea.TRACTION
    for _ in range(3):
        cl = record_answer(cl, area, Verdict.VAGUE)
    assert area_state(cl, area).probeCount == 3
    move = decide_next(cl, "seed_vc", 3, MAX_TURNS, current_area=area)
    assert move.action == "ask_new"
    assert move.area != area


def test_conceded_advances_immediately():
    cl = fresh_checklist()
    cl = record_answer(cl, ProbeArea.PROBLEM_EVIDENCE, Verdict.CONCEDED)
    move = decide_next(cl, "seed_vc", 1, MAX_TURNS, current_area=ProbeArea.PROBLEM_EVIDENCE)
    assert move.action == "ask_new"
    assert move.area != ProbeArea.PROBLEM_EVIDENCE


def test_answered_advances_immediately():
    cl = fresh_checklist()
    cl = record_answer(cl, ProbeArea.PROBLEM_EVIDENCE, Verdict.ANSWERED)
    move = decide_next(cl, "seed_vc", 1, MAX_TURNS, current_area=ProbeArea.PROBLEM_EVIDENCE)
    assert move.action == "ask_new"


def test_angel_allows_only_one_follow_up():
    cl = fresh_checklist()
    area = ProbeArea.FOUNDER_FIT
    cl = record_answer(cl, area, Verdict.VAGUE)
    assert decide_next(cl, "angel", 1, MAX_TURNS, current_area=area).action == "follow_up"
    cl = record_answer(cl, area, Verdict.VAGUE)
    assert decide_next(cl, "angel", 2, MAX_TURNS, current_area=area).action == "ask_new"


def test_areas_follow_archetype_priority_order():
    cl = fresh_checklist()
    first = decide_next(cl, "seed_vc", 0, MAX_TURNS).area
    assert first == ProbeArea.PROBLEM_EVIDENCE
    angel_first = decide_next(cl, "angel", 0, MAX_TURNS).area
    assert angel_first == ProbeArea.FOUNDER_FIT


def test_interview_ends_at_max_turns():
    cl = fresh_checklist()
    assert decide_next(cl, "seed_vc", MAX_TURNS, MAX_TURNS).action == "end"


def test_interview_ends_when_all_areas_have_a_verdict():
    cl = fresh_checklist()
    for a in ProbeArea:
        cl = record_answer(cl, a, Verdict.ANSWERED)
    assert decide_next(cl, "seed_vc", 9, MAX_TURNS).action == "end"


def test_probe_count_never_exceeds_max_followups_plus_one():
    """Simulated full run: no area is ever asked more than 1 + max_followups times."""
    cl = fresh_checklist()
    current = decide_next(cl, "seed_vc", 0, MAX_TURNS).area
    for turn in range(1, MAX_TURNS + 1):
        cl = record_answer(cl, current, Verdict.VAGUE)
        move = decide_next(cl, "seed_vc", turn, MAX_TURNS, current_area=current)
        if move.action == "end":
            break
        current = move.area
    assert all(c.probeCount <= 3 for c in cl), [(c.area, c.probeCount) for c in cl]


def test_is_resolved_rules():
    cl = fresh_checklist()
    s = area_state(cl, ProbeArea.MOAT)
    assert not is_resolved(s, 2)
    assert is_resolved(s.model_copy(update={"verdict": Verdict.ANSWERED}), 2)
    assert is_resolved(s.model_copy(update={"verdict": Verdict.CONCEDED}), 2)
    assert not is_resolved(s.model_copy(update={"verdict": Verdict.VAGUE, "probeCount": 1}), 2)
    assert is_resolved(s.model_copy(update={"verdict": Verdict.VAGUE, "probeCount": 3}), 2)


def test_weakest_areas_ranks_dodged_worst():
    cl = fresh_checklist()
    cl = record_answer(cl, ProbeArea.MOAT, Verdict.ANSWERED)
    cl = record_answer(cl, ProbeArea.TRACTION, Verdict.DODGED)
    cl = record_answer(cl, ProbeArea.WHY_NOW, Verdict.VAGUE)
    cl = record_answer(cl, ProbeArea.FOUNDER_FIT, Verdict.CONCEDED)
    assert weakest_areas(cl, 3) == [ProbeArea.TRACTION, ProbeArea.WHY_NOW, ProbeArea.FOUNDER_FIT]


def test_progress_counts_resolved_only():
    cl = fresh_checklist()
    assert progress(cl) == (0, 9)
    cl = record_answer(cl, ProbeArea.MOAT, Verdict.ANSWERED)
    assert progress(cl) == (1, 9)
    cl = record_answer(cl, ProbeArea.TRACTION, Verdict.VAGUE)
    assert progress(cl) == (1, 9)  # vague once is not resolved


# ---------------- depth modes ----------------

def test_quick_mode_covers_six_areas_full_covers_eight():
    assert len(fresh_checklist("quick")) == 6
    assert len(fresh_checklist("full")) == 9
    assert len(fresh_checklist()) == 9  # default is full


def test_quick_mode_allows_only_one_follow_up():
    from app.engine import max_followups_for
    assert max_followups_for("quick", "seed_vc") == 1
    assert max_followups_for("full", "seed_vc") == 2
    # an archetype that is already gentler stays gentler
    assert max_followups_for("full", "angel") == 1


def test_quick_mode_never_asks_an_area_outside_its_set():
    from app.models import QUICK_AREAS
    cl = fresh_checklist("quick")
    allowed = set(QUICK_AREAS)
    current = decide_next(cl, "seed_vc", 0, 9, depth="quick").area
    assert current in allowed
    for turn in range(1, 12):
        cl = record_answer(cl, current, Verdict.VAGUE)
        move = decide_next(cl, "seed_vc", turn, 9, current_area=current, depth="quick")
        if move.action == "end":
            break
        assert move.area in allowed, f"quick mode asked about {move.area}"
        current = move.area


def test_quick_interview_ends_within_nine_turns():
    cl = fresh_checklist("quick")
    current = decide_next(cl, "seed_vc", 0, 9, depth="quick").area
    turns = 1
    for turn in range(1, 20):
        cl = record_answer(cl, current, Verdict.ANSWERED)
        move = decide_next(cl, "seed_vc", turn, 9, current_area=current, depth="quick")
        if move.action == "end":
            break
        current = move.area
        turns += 1
    assert turns <= 9, f"quick mode ran {turns} turns"


def test_quick_mode_prioritises_the_decisive_areas():
    """Free-substitute and traction must be in scope; why-now and founder-fit are dropped."""
    from app.models import QUICK_AREAS
    assert ProbeArea.FREE_SUBSTITUTE in QUICK_AREAS
    assert ProbeArea.TRACTION in QUICK_AREAS
    assert ProbeArea.PROBLEM_EVIDENCE in QUICK_AREAS
    assert ProbeArea.WHY_NOW not in QUICK_AREAS
    assert ProbeArea.FOUNDER_FIT not in QUICK_AREAS


# ---------------- unclear answers are our fault, not theirs ----------------

def test_unclear_gets_one_rephrase_then_moves_on():
    """If our rewording did not land the second time, asking again is our failure."""
    cl = fresh_checklist()
    area = ProbeArea.TRACTION
    cl = record_answer(cl, area, Verdict.UNCLEAR)
    assert decide_next(cl, "seed_vc", 1, MAX_TURNS, current_area=area).action == "follow_up"
    cl = record_answer(cl, area, Verdict.UNCLEAR)
    assert decide_next(cl, "seed_vc", 2, MAX_TURNS, current_area=area).action == "ask_new"


def test_not_researched_is_never_pressed_again():
    """Saying 'I haven't looked into that' is a useful answer, not an evasion."""
    cl = fresh_checklist()
    cl = record_answer(cl, ProbeArea.TRACTION, Verdict.NOT_RESEARCHED)
    move = decide_next(cl, "seed_vc", 1, MAX_TURNS, current_area=ProbeArea.TRACTION)
    assert move.action == "ask_new"
    assert is_resolved(area_state(cl, ProbeArea.TRACTION), 2)


def test_unclear_does_not_count_against_the_business():
    """A misread question says nothing about the startup, so it must not rank as a weakness."""
    cl = fresh_checklist()
    cl = record_answer(cl, ProbeArea.MOAT, Verdict.UNCLEAR)
    cl = record_answer(cl, ProbeArea.TRACTION, Verdict.PARTIAL)
    cl = record_answer(cl, ProbeArea.WHY_NOW, Verdict.DODGED)
    weakest = weakest_areas(cl, 3)
    assert weakest[0] == ProbeArea.WHY_NOW
    assert weakest[1] == ProbeArea.TRACTION
    assert weakest.index(ProbeArea.MOAT) == 2


def test_legacy_verdict_names_still_work():
    assert Verdict.VAGUE is Verdict.PARTIAL
    assert Verdict.CONCEDED is Verdict.NOT_RESEARCHED


# ---------------- adaptive quick overview: the six user types ----------------

def _run(verdict_for, depth="quick", cap=None):
    """Walk a whole interview, choosing each answer's verdict via a callback.
    Returns (areas asked in order, whether it terminated)."""
    from app.engine import max_turns_for
    cap = cap or max_turns_for(depth)
    cl = fresh_checklist(depth)
    mv = decide_next(cl, "seed_vc", 0, cap, depth=depth)
    asked, cur = [], mv.area
    for turn in range(1, 60):
        asked.append(cur)
        cl = record_answer(cl, cur, verdict_for(cur, cl))
        mv = decide_next(cl, "seed_vc", turn, cap, current_area=cur, depth=depth)
        if mv.action == "end":
            return asked, True, cl
        cur = mv.area
    return asked, False, cl


def test_user_a_detailed_answers_reaches_the_report_quickly():
    asked, ended, cl = _run(lambda a, cl: Verdict.ANSWERED)
    assert ended
    assert len(asked) == 6, f"a well-answered quick overview should be 6 questions, got {len(asked)}"


def test_user_c_says_they_do_not_know_and_is_never_asked_twice():
    """Honest 'I haven't researched that' is a usable answer. Never re-ask it."""
    asked, ended, cl = _run(lambda a, cl: Verdict.NOT_RESEARCHED)
    assert ended
    assert len(asked) == 6, "saying you don't know must not trigger follow-ups"
    assert all(c.probeCount == 1 for c in cl)


def test_user_b_unclear_answers_trigger_extra_questions_then_stop():
    """Nothing usable comes back, so we ask again — but not forever."""
    asked, ended, cl = _run(lambda a, cl: Verdict.UNCLEAR)
    assert ended, "the interview must terminate even when nothing lands"
    assert len(asked) > 6, "gaps should produce extra targeted questions"
    assert all(c.probeCount <= 3 for c in cl), "no area may be asked more than three times"


def test_user_e_partial_information_asks_only_about_the_gap():
    """One area unclear, the rest fine: exactly that area gets revisited."""
    from app.models import ProbeArea

    def verdicts(area, cl):
        return Verdict.UNCLEAR if area is ProbeArea.TRACTION else Verdict.ANSWERED

    asked, ended, cl = _run(verdicts)
    assert ended
    revisited = [a for a in asked if a is ProbeArea.TRACTION]
    assert len(revisited) > 1, "the gap should be revisited"
    for a in set(asked):
        if a is not ProbeArea.TRACTION:
            assert asked.count(a) == 1, f"{a.value} was asked again despite a good answer"


def test_gap_sweep_never_revisits_an_area_the_user_already_answered():
    from app.engine import gaps
    cl = fresh_checklist("quick")
    for c in list(cl):
        cl = record_answer(cl, c.area, Verdict.ANSWERED)
    assert gaps(cl) == [], "answered areas must never appear as gaps"


def test_not_researched_is_not_treated_as_a_gap():
    from app.engine import gaps, has_usable_answer
    cl = fresh_checklist("quick")
    cl = record_answer(cl, ProbeArea.TRACTION, Verdict.NOT_RESEARCHED)
    assert has_usable_answer(area_state(cl, ProbeArea.TRACTION))
    assert ProbeArea.TRACTION not in gaps(cl)


def test_the_full_interview_also_terminates_when_nothing_lands():
    asked, ended, cl = _run(lambda a, cl: Verdict.UNCLEAR, depth="full")
    assert ended
    assert all(c.probeCount <= 3 for c in cl)
