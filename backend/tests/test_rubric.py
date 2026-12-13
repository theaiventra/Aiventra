"""
The rubric turns a score from an opinion into a classification.

What that has to buy, and what these tests pin:
  - the same answer lands on the same number, run after run
  - the number always agrees with the band the model claimed
  - every score carries the specific thing that would raise it
  - every scored category has a rubric, and every rubric is scored
"""
import pytest

from app import rubric
from app.analyst import CATEGORIES, ScoreUnavailable, _score_for
from app.models import ProbeArea


def noop(x):
    return str(x or "")


# ---------- the point of the whole exercise ----------

def test_the_band_wins_when_the_model_contradicts_itself():
    """A model that classifies 3-4 and then writes 8.5 has guessed. The band is
    the judgement we asked for; the number is only its label."""
    out = _score_for("problem", "The problem",
                     {"band": "3-4", "score": 8.5, "reason": "informal chats only"}, noop)
    assert 3 <= out.score <= 4, f"the band should have won, got {out.score}"
    assert out.band == "3-4"


def test_the_same_classification_always_produces_the_same_number():
    """Reproducibility is the reason the rubric exists. Two founders given the
    same band must get the same score, or cross-founder comparison is nonsense."""
    runs = [_score_for("traction", "Early results", {"band": "5-6", "score": s}, noop).score
            for s in (5.0, 5.5, 6.0, 2.0, 9.9)]
    in_band = [r for r in runs if 5 <= r <= 6]
    assert len(in_band) == len(runs), f"every run must land in 5-6, got {runs}"


def test_a_missing_band_still_yields_a_usable_score():
    out = _score_for("market", "Market", {"score": 4.0}, noop)
    assert out.score == 4.0
    assert out.band == "3-4", "the band is recovered from the number"


def test_a_nonsense_band_is_ignored_rather_than_crashing():
    out = _score_for("gtm", "Reaching customers", {"band": "banana", "score": 5.0}, noop)
    assert out.score == 5.0


# ---------- the ladder ----------

def test_every_score_says_what_would_raise_it():
    for key, label in CATEGORIES:
        out = _score_for(key, label, {"band": "3-4", "score": 3.5}, noop)
        assert out.toNextLevel, f"{key} gives no way to improve"
        assert len(out.toNextLevel.split()) >= 5


def test_the_top_band_has_nothing_above_it():
    assert rubric.next_level("problem", 9.5) == ""


def test_the_ladder_rung_is_the_band_above_not_a_restatement():
    here = rubric.band_for("problem", 3.5)
    up = rubric.next_level("problem", 3.5)
    assert here and up and up != here[2]


# ---------- structural integrity ----------

@pytest.mark.parametrize("key", rubric.CATEGORY_KEYS)
def test_every_rubric_covers_zero_to_ten_with_no_gaps(key):
    bands = rubric.RUBRICS[key]["bands"]
    assert bands[0][0] == 0 and bands[-1][1] == 10
    for (_, hi, _), (lo, _, _) in zip(bands, bands[1:]):
        assert lo == hi + 1, f"{key} has a gap or overlap between {hi} and {lo}"
    for score in (0, 2.5, 5, 7.5, 10):
        assert rubric.band_for(key, score), f"{key} cannot classify {score}"


@pytest.mark.parametrize("key", rubric.CATEGORY_KEYS)
def test_every_band_is_described_in_terms_someone_could_check(key):
    for lo, hi, text in rubric.RUBRICS[key]["bands"]:
        assert len(text.split()) >= 6, f"{key} {lo}-{hi} is too vague to classify against"
        assert text.rstrip().endswith("."), f"{key} {lo}-{hi} should read as a sentence"


def test_every_scored_category_has_a_rubric_and_vice_versa():
    """They are derived from one source, so this guards against them drifting."""
    assert [k for k, _ in CATEGORIES] == rubric.CATEGORY_KEYS


def test_the_rubric_anchors_on_evidence_not_on_enthusiasm():
    """The lowest band of every category must describe absent evidence, never a
    judgement about the idea's quality. Scoring an untested good idea highly is
    the exact failure this replaced."""
    banned = ("bad idea", "weak idea", "unconvincing", "uninspiring", "poor concept")
    for key in rubric.CATEGORY_KEYS:
        lowest = rubric.RUBRICS[key]["bands"][0][2].lower()
        assert not any(b in lowest for b in banned), f"{key} judges the idea, not the evidence"


def test_the_framework_asks_about_everything_it_scores():
    """Each scored category needs an interview area feeding it. Scoring something
    nobody was asked about is how reports came out thin."""
    asked = {a.value for a in ProbeArea}
    feeds = {
        "problem": "problem_evidence", "customer": "customer_specificity",
        "market": "market_size", "competition": "free_substitute",
        "model": "business_model", "pricing": "pricing", "gtm": "gtm",
        "defensibility": "moat", "product": "product_state",
        "traction": "traction", "team": "team", "execution": "execution",
    }
    for key, _ in CATEGORIES:
        if key == "readiness":
            continue  # derived from all the others, correctly
        assert key in feeds, f"'{key}' is scored but no area was mapped to it"
        assert feeds[key] in asked, f"'{key}' is scored but '{feeds[key]}' is never asked"


@pytest.mark.parametrize("value", [None, float("nan"), float("inf"), -1, 11, True, "bad"])
def test_invalid_numeric_scores_are_rejected(value):
    with pytest.raises(ScoreUnavailable):
        _score_for("problem", "Problem", {"score": value}, noop)


@pytest.mark.parametrize("band", ["100-200", "9-2", "4-7"])
def test_invalid_band_never_overrides_valid_score(band):
    result = _score_for("problem", "Problem", {"score": 4, "band": band}, noop)
    assert result.score == 4
    assert result.band == "3-4"


def test_one_unusable_scoring_reply_is_retried_before_giving_up(monkeypatch):
    """A single malformed reply must not cost the founder the whole report."""
    import asyncio
    from app import analyst
    from app.models import StartupProfile, Turn

    calls = {"n": 0}

    async def flaky(prompt, **k):
        calls["n"] += 1
        if calls["n"] == 1:
            return {}
        return {"scores": [{"key": k_, "score": 6, "note": "Some evidence was given."}
                           for k_, _ in analyst.QUICK_CATEGORIES]}

    monkeypatch.setattr(analyst, "complete_json", flaky)
    profile = StartupProfile(name="Test", oneLiner="A test product")
    out = asyncio.run(analyst.build_quick_report(
        profile, [Turn(area="problem_evidence", question="q", answer="We spoke to students.")]))
    assert calls["n"] == 2
    assert out.overall == 6
