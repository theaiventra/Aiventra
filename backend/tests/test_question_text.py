"""
A question the founder cannot understand is worse than no question.

These exist because a real regression shipped: the prompt was full of
"LABEL: value" lines, the model started prefixing its output with a topic label,
and taking the first line turned that label into the question. Founders saw
"Traction" and "Status" where a sentence should have been.
"""
import pytest

from app.questioner import FALLBACK, MIN_WORDS, _clean
from app.models import ProbeArea


# ---------- the regression ----------

def test_a_topic_label_on_its_own_line_is_not_mistaken_for_the_question():
    out = _clean("Traction\nHow many people have signed up or used it so far?")
    assert out == "How many people have signed up or used it so far?"


def test_a_bare_label_alone_is_rejected_outright():
    for junk in ("Traction", "Status", "Pricing?", "What to do", "Next steps"):
        assert _clean(junk) == "", f"{junk!r} should never reach a founder"


def test_a_label_prefix_on_the_same_line_is_stripped():
    out = _clean("Traction: How many people have used it so far, even informally?")
    assert out.startswith("How many people")


def test_an_explicit_question_prefix_is_stripped():
    out = _clean('Question: What made you start working on this particular problem?')
    assert out == "What made you start working on this particular problem?"


# ---------- normal behaviour ----------

def test_a_plain_question_passes_through_untouched():
    q = "Which college students are you focusing on, and what are they studying?"
    assert _clean(q) == q


def test_surrounding_quotes_are_removed():
    q = "How many students have tried it so far, even informally?"
    assert _clean(f'"{q}"') == q


def test_the_first_real_question_wins_over_later_commentary():
    out = _clean(
        "Here is my question.\n"
        "How many students have paid you anything so far, even a small amount?\n"
        "This will help assess traction."
    )
    assert out.startswith("How many students have paid")


def test_a_long_statement_survives_when_no_question_mark_is_present():
    """Better than nothing, and rare. A fragment is not."""
    out = _clean("Tell me a little about how you first noticed this problem happening")
    assert out.startswith("Tell me a little")


def test_empty_and_whitespace_produce_nothing_so_the_caller_falls_back():
    assert _clean("") == ""
    assert _clean("   \n\n  ") == ""


# ---------- the fallbacks are themselves acceptable questions ----------

@pytest.mark.parametrize("area", list(ProbeArea))
def test_every_written_fallback_is_a_real_sentence(area):
    q = FALLBACK[area]
    assert "?" in q, f"{area} fallback is not a question"
    assert len(q.split()) >= MIN_WORDS, f"{area} fallback is too short to understand"
    assert q[0].isupper()


@pytest.mark.parametrize("area", list(ProbeArea))
def test_every_written_fallback_survives_cleaning(area):
    """If cleaning rejected a fallback, a rejected model answer would leave nothing."""
    assert _clean(FALLBACK[area]) != ""
