"""The anti-fabrication gates. A number may only appear if the founder said it."""
from app.verify import (
    normalise, strip_unsupported_claims, unsupported_numbers, verify_quote,
)


def test_verify_quote_accepts_verbatim():
    answer = "We have about 40 people on the waitlist and 3 paying pilots."
    assert verify_quote("40 people on the waitlist", answer) == "40 people on the waitlist"


def test_verify_quote_is_whitespace_and_case_insensitive():
    answer = "We  have   FORTY users"
    assert verify_quote("forty users", answer) == "forty users"


def test_verify_quote_rejects_paraphrase():
    answer = "We have a lot of interest from students."
    assert verify_quote("we have 200 interested students", answer) is None


def test_verify_quote_rejects_empty():
    assert verify_quote("", "anything") is None
    assert verify_quote("   ", "anything") is None


def test_unsupported_numbers_flags_invented_figures():
    said = "We have 40 people on the waitlist."
    assert unsupported_numbers("They project 5000 users by December.", said) == {"5000"}


def test_unsupported_numbers_allows_numbers_the_founder_said():
    said = "We have 40 people on the waitlist and revenue of 12000 rupees."
    assert unsupported_numbers("The 40 waitlist signups and 12000 in revenue are real.", said) == set()


def test_unsupported_numbers_ignores_small_ordinals():
    said = "We have no users yet."
    assert unsupported_numbers("Priority 1: talk to 5 founders.", said) == set()


def test_unsupported_numbers_handles_thousands_separators():
    said = "We did 1,200 in revenue last month."
    assert unsupported_numbers("Revenue was 1200.", said) == set()


def test_strip_unsupported_claims_removes_only_the_bad_sentence():
    said = "We have 40 people on the waitlist."
    body = "The waitlist has 40 people. Projected ARR is 250000 by next year. Retention looks healthy."
    out = strip_unsupported_claims(body, said)
    assert "40 people" in out
    assert "250000" not in out
    assert "Retention looks healthy." in out


def test_strip_unsupported_claims_can_empty_a_fully_fabricated_body():
    said = "We have not launched."
    body = "They reached 90000 users. Revenue hit 45000 last quarter."
    assert strip_unsupported_claims(body, said) == ""


def test_normalise_collapses_whitespace():
    assert normalise("  A   B \n C ") == "a b c"


def test_small_traction_number_is_not_an_ordinal():
    assert unsupported_numbers("There are 9 paying customers.", "No paying customers.") == {"9"}


def test_revenue_cannot_be_inferred_from_prototype_spend():
    assert unsupported_numbers("Revenue is $1000 per month.", "We spent $1,000 on a prototype.") == {"1000"}


def test_survey_count_does_not_validate_customer_count():
    assert unsupported_numbers("There are 100 customers.", "100 survey responses.") == {"100"}


def test_supported_small_customer_count_is_preserved():
    assert unsupported_numbers("There are 3 paying customers.", "We have 3 paying customers.") == set()


def test_total_customers_do_not_establish_paying_customers():
    assert unsupported_numbers("There are 3 paying customers.", "We have 3 customers.") == {"3"}
