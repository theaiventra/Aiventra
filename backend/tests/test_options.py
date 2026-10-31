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
from app.questioner import (CONCEDE, FALLBACK_MULTI, FALLBACK_OPTIONS, FREEFORM,
                            _multi, _options, ask)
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
    # Two of three were dropped, so the written options take over — still usable.
    for written in FALLBACK_OPTIONS[ProbeArea.PROBLEM_EVIDENCE]:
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


# ---------- multi-select ----------

def test_multi_comes_from_the_model_when_its_options_are_used(monkeypatch):
    _stub(monkeypatch, {"question": FOLLOW_UP_Q,
                        "options": ["I spoke to people", "I watched it happen"], "multi": True})
    assert _follow_up().multi is True
    _stub(monkeypatch, {"question": FOLLOW_UP_Q,
                        "options": ["Just me", "Me and a co-founder"], "multi": False})
    assert _follow_up().multi is False


def test_multi_defaults_to_false_when_the_model_says_nothing(monkeypatch):
    _stub(monkeypatch, {"question": FOLLOW_UP_Q, "options": ["A thing", "Another thing"]})
    assert _follow_up().multi is False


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
