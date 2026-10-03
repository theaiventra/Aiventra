"""
Tappable answers, and the rule that keeps them safe.

Tapping an option makes it the founder's answer in the transcript, and the report
treats the transcript as their own words. So an option may never contain a
figure — otherwise the product would be putting a number in their mouth and then
quoting it back to them as evidence.
"""
import pytest

from app.questioner import CONCEDE, FALLBACK_OPTIONS, FREEFORM, _options
from app.models import ProbeArea

AREA = ProbeArea.TRACTION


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
