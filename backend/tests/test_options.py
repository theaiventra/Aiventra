"""
Tappable answers, and the rule that keeps them safe.

Tapping an option makes it the founder's answer in the transcript, and the report
treats the transcript as their own words. So an option may never contain a
figure — otherwise the product would be putting a number in their mouth and then
quoting it back to them as evidence.
"""
import asyncio

import pytest

from app import questioner
from app.questioner import (CONCEDE, FALLBACK_MULTI, FALLBACK_OPTIONS,
                            FOLLOWUP_FALLBACK_OPTIONS, FREEFORM, _multi, _options,
                            ask, chosen)
from app.models import ProbeArea, StartupProfile, Turn

AREA = ProbeArea.TRACTION

PROFILE = StartupProfile(
    name="PitchPilot", oneLiner="AI pitch practice for student founders",
    industry="edtech", stage="idea", targetCustomer="student founders",
    team="solo", country="India",
)

FOLLOW_UP_Q = ("Could you describe the exact problem they have, and what specific "
               "conversations you've had with them about it?")


def _stub(monkeypatch, payload):
    """Make the model return exactly `payload`, and record what it was asked."""
    seen = {}

    async def fake(prompt, **kw):
        seen["prompt"] = prompt
        seen["system"] = kw.get("system", "")
        if isinstance(payload, Exception):
            raise payload
        return payload
    monkeypatch.setattr(questioner, "complete_json", fake)
    return seen


def _follow_up(suggested=FOLLOW_UP_Q, area=ProbeArea.PROBLEM_EVIDENCE):
    transcript = [Turn(area=area, question="What problem are you solving?",
                       answer="Students really struggle with pitch prep.", verdict="vague")]
    return asyncio.run(ask(
        PROFILE, "seed_vc", area, True, transcript,
        suggested_followup=suggested, missing="who, and what they said",
    ))


# ---------- the rule that matters ----------

def test_an_option_containing_a_number_is_dropped():
    out = _options(
        ["About 40 people signed up", "Nobody has used it yet", "A few people tried it"],
        AREA,
    )
    assert not any("40" in o for o in out)
    assert "Nobody has used it yet" in out


def test_prices_and_dates_are_dropped_too():
    out = _options(["We charge 200 a month", "We charge a monthly fee",
                    "Launched in 2025", "Not launched yet"], ProbeArea.BUSINESS_MODEL)
    assert all(not any(ch.isdigit() for ch in o) for o in out)


def test_dropping_most_options_falls_back_to_the_written_ones():
    out = _options(["12 users", "300 signups", "5 customers"], AREA)
    for written in FALLBACK_OPTIONS[AREA]:
        assert written in out


# ---------- the escape hatches ----------

def test_there_is_always_a_way_to_type_your_own_answer():
    out = _options(["People are paying", "Nobody yet"], AREA)
    assert out[-1] == FREEFORM


def test_an_honest_gap_is_always_offered():
    out = _options(["People are paying", "People are using it for free"], AREA)
    assert CONCEDE in out


def test_the_concede_option_is_not_duplicated_when_one_already_exists():
    out = _options(
        ["People are paying", "People use it for free", "Nothing yet, it is not launched"],
        AREA,
    )
    concedes = [o for o in out if o == CONCEDE or "nothing yet" in o.lower()]
    assert len(concedes) == 1


# ---------- shape ----------

def test_options_stay_short_and_few():
    out = _options(
        ["People are paying", "People are using it but not paying",
         "Some interest", "Nothing yet", "A fifth one", "A sixth one"],
        AREA,
    )
    assert len(out) <= 6, "four real options plus the two escape hatches"
    assert all(len(o.split()) <= 12 for o in out)


def test_duplicates_are_removed():
    out = _options(["People are paying", "people are paying", "Nobody yet"], AREA)
    assert len([o for o in out if o.lower() == "people are paying"]) == 1


def test_nothing_from_the_model_still_produces_usable_options():
    for bad in (None, [], ["", "   "]):
        out = _options(bad, AREA)
        assert len(out) >= 3
        assert out[-1] == FREEFORM


# ---------- follow-ups get options too ----------
#
# A follow-up used to ship with only the two escape hatches, on the theory that
# any option would guess at the founder's specifics. Options can instead name the
# KIND of evidence behind the answer, which is category-level and safe — and the
# follow-up is exactly where people abandon the interview if forced to type.

def test_a_follow_up_keeps_the_evaluators_question_word_for_word(monkeypatch):
    _stub(monkeypatch, {
        "question": "Some rewrite the model preferred?",
        "options": ["I spoke to a few people informally", "I ran proper interviews",
                    "I watched it happen but did not ask"],
        "multi": True,
    })
    out = _follow_up()
    assert out.question == FOLLOW_UP_Q, "the evaluator knows what was missing; its wording wins"


def test_a_follow_up_now_offers_more_than_the_two_escape_hatches(monkeypatch):
    _stub(monkeypatch, {
        "question": FOLLOW_UP_Q,
        "options": ["I spoke to a few people informally", "I ran proper interviews",
                    "I watched it happen but did not ask"],
        "multi": True,
    })
    out = _follow_up()
    real = [o for o in out.options if o not in (CONCEDE, FREEFORM)]
    assert len(real) == 3
    assert CONCEDE in out.options and out.options[-1] == FREEFORM


def test_the_model_is_told_the_question_is_fixed_and_what_was_missing(monkeypatch):
    seen = _stub(monkeypatch, {"question": FOLLOW_UP_Q, "options": ["A", "B"]})
    _follow_up()
    assert FOLLOW_UP_Q in seen["prompt"]
    assert "word for word" in seen["prompt"]
    assert "who, and what they said" in seen["prompt"]
    assert "Never a specific name" in seen["prompt"]


def test_follow_up_options_still_obey_the_no_figures_rule(monkeypatch):
    _stub(monkeypatch, {
        "question": FOLLOW_UP_Q,
        "options": ["I spoke to 12 students", "I ran 3 interviews", "I have not asked yet"],
    })
    out = _follow_up()
    assert all(not any(ch.isdigit() for ch in o) for o in out.options)
    # Two of three were dropped, so the written FOLLOW-UP options take over.
    for written in FOLLOWUP_FALLBACK_OPTIONS[ProbeArea.PROBLEM_EVIDENCE]:
        assert written in out.options


def test_a_follow_up_survives_a_model_failure(monkeypatch):
    _stub(monkeypatch, RuntimeError("provider down"))
    out = _follow_up()
    assert out.question == FOLLOW_UP_Q
    assert len(out.options) >= 3
    assert out.options[-1] == FREEFORM


def test_a_follow_up_with_no_usable_suggestion_falls_through_to_the_model(monkeypatch):
    seen = _stub(monkeypatch, {"question": "Which students have you actually spoken to about this?",
                               "options": ["First years", "Final years"]})
    out = _follow_up(suggested="Be specific.")  # a fragment, not a question
    assert "word for word" not in seen["prompt"]
    assert out.question.startswith("Which students")


# ---------- never offer back what they just said ----------
#
# The bug: a founder tapped "I have this problem myself; I have spoken to people
# who have it", was asked for specifics, and was shown those same two options
# again. Tapping them again produced a third identical question.

TAPPED = "I have this problem myself; I have spoken to people who have it"


def _after_tap(answer=TAPPED, area=ProbeArea.PROBLEM_EVIDENCE):
    transcript = [Turn(area=area, question="What problem are you solving?",
                       answer=answer, verdict="vague")]
    return asyncio.run(ask(PROFILE, "seed_vc", area, True, transcript,
                           suggested_followup=FOLLOW_UP_Q, missing="who, and what they said"))


def test_chosen_recovers_each_tapped_option():
    t = [Turn(area=ProbeArea.PROBLEM_EVIDENCE, question="q", answer=TAPPED),
         Turn(area=ProbeArea.TEAM, question="q", answer="Just me")]
    assert chosen(t, ProbeArea.PROBLEM_EVIDENCE) == [
        "I have this problem myself", "I have spoken to people who have it"]
    assert chosen(t, ProbeArea.TEAM) == ["Just me"]


def test_the_model_cannot_offer_back_what_was_just_chosen(monkeypatch):
    _stub(monkeypatch, {"question": FOLLOW_UP_Q, "multi": True, "options": [
        "I have this problem myself", "I have spoken to people who have it",
        "I ran proper interviews", "I watched it happen but did not ask"]})
    out = _after_tap()
    assert "I have this problem myself" not in out.options
    assert "I have spoken to people who have it" not in out.options
    assert "I ran proper interviews" in out.options


def test_the_written_fallback_cannot_offer_it_back_either(monkeypatch):
    _stub(monkeypatch, RuntimeError("provider down"))
    out = _after_tap(answer="I have spoken to a few people informally")
    assert "I have spoken to a few people informally" not in out.options
    assert "I ran proper interviews with people who have it" in out.options


def test_a_problem_follow_up_falls_back_to_evidence_options_not_the_same_ones(monkeypatch):
    _stub(monkeypatch, RuntimeError("provider down"))
    out = _after_tap()
    first = set(FALLBACK_OPTIONS[ProbeArea.PROBLEM_EVIDENCE])
    assert not first & set(out.options), "the follow-up must not repeat the first question's options"
    assert out.multi is True


def test_the_model_is_told_what_was_already_chosen(monkeypatch):
    seen = _stub(monkeypatch, {"question": FOLLOW_UP_Q, "options": ["A thing", "Another"]})
    _after_tap()
    assert "ALREADY chosen" in seen["prompt"]
    assert "I have this problem myself" in seen["prompt"]


# ---------- the first problem question predicts the problem ----------
#
# Describing the problem from a blank box is where people stall. We know the
# product and the customer from onboarding, so offer the problems it could be
# solving and let the founder pick or correct.

PROBLEMS = [
    "Student founders freeze when judges ask hard questions",
    "Founders do not know what investors will ask",
    "There is nobody to practise a pitch with",
    "Feedback from friends is too polite to be useful",
    "Pitch decks are rewritten the night before demo day",
]


def _first_problem(monkeypatch, payload=None):
    seen = _stub(monkeypatch, payload or {
        "question": "Which of these is closest to the problem PitchPilot solves for student founders?",
        "options": PROBLEMS, "multi": True})
    out = asyncio.run(ask(PROFILE, "seed_vc", ProbeArea.PROBLEM_EVIDENCE, False, []))
    return out, seen


def test_the_first_problem_question_asks_the_model_for_problem_statements(monkeypatch):
    _, seen = _first_problem(monkeypatch)
    assert "first question about the PROBLEM" in seen["prompt"]
    assert "not a feature of the" in seen["prompt"]
    # It is worked out from what onboarding told us.
    assert PROFILE.oneLiner in seen["prompt"]
    assert PROFILE.targetCustomer in seen["prompt"]


def test_it_shows_up_to_five_problem_statements_plus_the_escape_hatches(monkeypatch):
    out, _ = _first_problem(monkeypatch)
    real = [o for o in out.options if o not in (CONCEDE, FREEFORM)]
    assert real == PROBLEMS
    assert out.options[-1] == FREEFORM, "typing your own is always there"
    assert out.multi is True


def test_problem_statements_still_cannot_carry_numbers(monkeypatch):
    out, _ = _first_problem(monkeypatch, {
        "question": "Which of these is closest?", "multi": True,
        "options": ["Founders lose 3 hours a week rehearsing", *PROBLEMS[:3]]})
    assert all(not any(ch.isdigit() for ch in o) for o in out.options)


def test_the_hint_matches_a_problem_statement_question(monkeypatch):
    out, _ = _first_problem(monkeypatch)
    assert out.hint == questioner.PROBLEM_FIRST_HINT
    # On the written fallback the question is the two-part one, so no override.
    _stub(monkeypatch, RuntimeError("down"))
    out = asyncio.run(ask(PROFILE, "seed_vc", ProbeArea.PROBLEM_EVIDENCE, False, []))
    assert out.hint == ""


def test_the_problem_statement_mode_is_only_for_the_first_ask(monkeypatch):
    seen = _stub(monkeypatch, {"question": FOLLOW_UP_Q, "options": ["A", "B"]})
    _after_tap()
    assert "first question about the PROBLEM" not in seen["prompt"]
    seen = _stub(monkeypatch, {"question": "Who decides to pay for this?", "options": ["A", "B"]})
    asyncio.run(ask(PROFILE, "seed_vc", ProbeArea.PRICING, False, []))
    assert "first question about the PROBLEM" not in seen["prompt"]


# ---------- multi-select ----------

TEAM_Q = "Who is building this with you at the moment, and which skills are you missing?"


def test_on_ladder_topics_multi_comes_from_the_model(monkeypatch):
    _stub(monkeypatch, {"question": TEAM_Q,
                        "options": ["Just me", "Me and a co-founder"], "multi": False})
    assert _follow_up(TEAM_Q, ProbeArea.TEAM).multi is False
    _stub(monkeypatch, {"question": TEAM_Q,
                        "options": ["I need a designer", "I need a salesperson"], "multi": True})
    assert _follow_up(TEAM_Q, ProbeArea.TEAM).multi is True


def test_on_ladder_topics_multi_defaults_to_false_when_the_model_says_nothing(monkeypatch):
    _stub(monkeypatch, {"question": TEAM_Q, "options": ["A thing", "Another thing"]})
    assert _follow_up(TEAM_Q, ProbeArea.TEAM).multi is False


CUSTOMER_Q = ("Within that group of pre-seed founders, do you picture helping first-time "
              "solo founders, technical teams transitioning to business, or serial entrepreneurs?")


def test_a_customer_question_always_allows_several_even_if_the_model_says_no(monkeypatch):
    """The live case: the model read 'A, B, or C?' as pick-one, but a founder can
    serve more than one of those groups."""
    _stub(monkeypatch, {"question": CUSTOMER_Q, "multi": False, "options": [
        "First-time solo founders", "Technical founders without sales experience",
        "Founders raising their very first institutional round"]})
    out = asyncio.run(ask(PROFILE, "seed_vc", ProbeArea.CUSTOMER_SPECIFICITY, False, []))
    assert out.multi is True


@pytest.mark.parametrize("area", sorted(questioner.MULTI_AREAS, key=lambda a: a.value))
def test_every_list_like_topic_allows_several_and_says_so_to_the_model(monkeypatch, area):
    seen = _stub(monkeypatch, {"question": "Which of these fit? Pick any that apply.",
                               "options": ["One kind", "Another kind", "A third kind"],
                               "multi": False})
    out = asyncio.run(ask(PROFILE, "seed_vc", area, False, []))
    assert out.multi is True
    assert "can all be true together" in seen["prompt"]


@pytest.mark.parametrize("area", [ProbeArea.PRODUCT_STATE, ProbeArea.TEAM,
                                  ProbeArea.TRACTION, ProbeArea.EXECUTION])
def test_ladder_topics_are_not_told_to_write_combinable_options(monkeypatch, area):
    seen = _stub(monkeypatch, {"question": "How far along is it?",
                               "options": ["Working", "Prototype"], "multi": False})
    out = asyncio.run(ask(PROFILE, "seed_vc", area, False, []))
    assert out.multi is False
    assert "can all be true together" not in seen["prompt"]


def test_written_customer_options_stay_single_because_they_are_a_ladder(monkeypatch):
    # "One narrow group" and "Anyone with this problem" contradict each other.
    _stub(monkeypatch, RuntimeError("provider down"))
    out = asyncio.run(ask(PROFILE, "seed_vc", ProbeArea.CUSTOMER_SPECIFICITY, False, []))
    assert out.multi is False


def test_written_options_decide_multi_when_the_models_were_dropped():
    opts = _options(["12 users", "300 signups"], ProbeArea.GTM)       # falls back
    assert _multi(True, ["12 users", "300 signups"], ProbeArea.GTM, opts) is True
    opts = _options(["12 users", "300 signups"], ProbeArea.TEAM)      # falls back
    assert _multi(True, ["12 users", "300 signups"], ProbeArea.TEAM, opts) is False


def test_multi_is_never_true_with_fewer_than_two_real_options():
    assert _multi(True, ["Only one"], ProbeArea.GTM, ["Only one", CONCEDE, FREEFORM]) is False


def test_multi_flag_tolerates_a_string_from_the_model():
    opts = ["I spoke to people", "I watched it happen", CONCEDE, FREEFORM]
    raw = ["I spoke to people", "I watched it happen"]
    assert _multi("true", raw, AREA, opts) is True
    assert _multi("false", raw, AREA, opts) is False
    assert _multi(None, raw, AREA, opts) is False


@pytest.mark.parametrize("area", FALLBACK_MULTI)
def test_multi_areas_have_written_options_that_can_coexist(area):
    # Sanity: a multi area must not be a stage/size ladder where only one applies.
    lowered = " ".join(FALLBACK_OPTIONS[area]).lower()
    assert "just me" not in lowered and "prototype" not in lowered


@pytest.mark.parametrize("area", list(ProbeArea))
def test_every_area_has_written_options_that_pass_their_own_rules(area):
    written = FALLBACK_OPTIONS[area]
    assert len(written) >= 3
    for o in written:
        assert not any(ch.isdigit() for ch in o), f"{area}: {o!r} contains a figure"
        assert len(o.split()) <= 12
    # At least one option must be the answer nobody wants to give. A menu of
    # only impressive answers is a leading question. For the team area that
    # answer is "just me", which is honest rather than negative.
    lowered = " ".join(written).lower()
    assert any(w in lowered for w in
               ("not", "nothing", "no ", "new to it", "just me", "only"))
