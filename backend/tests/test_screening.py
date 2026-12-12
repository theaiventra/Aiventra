"""
The screening checklist turns "the AI gave it a 7" into yes/no answers a
reviewer can check.

What that has to buy, and what these tests pin:
  - the same yes/no answers always add up to the same score
  - a yes counts only with the founder's exact words behind it
  - a question the interview never raised is left out, not held against them
  - the model cannot move a number: not a weight, not a point, not the score
  - a failed model call is shown as "not checked", never guessed

All pure. No model, no network.
"""
import asyncio

from app import screening
from app.models import ProbeArea, StartupProfile, Turn

PROFILE = StartupProfile(
    name="InternMatch", oneLiner="Helps college students find internships",
    stage="mvp", targetCustomer="final-year engineering students", team="Two founders",
)

TRANSCRIPT = [
    Turn(area=ProbeArea.PROBLEM_EVIDENCE, question="How do you know the problem is real?",
         answer="I spoke to 14 final-year students and most apply to 50 listings with no reply."),
    Turn(area=ProbeArea.TRACTION, question="Has anyone paid, or come back to use it again?",
         answer="Two colleges signed a pilot last month. Nobody has paid yet."),
    Turn(area=ProbeArea.TEAM, question="Who is building this?",
         answer="I write the code and my co-founder handles the colleges."),
]


def yes(quote: str) -> dict:
    return {"answer": "yes", "quote": quote}


NO = {"answer": "no", "quote": "", "missing": "Nothing was said about this."}


def answers(**given: dict) -> dict:
    """Every question answered no, except the ones passed in."""
    return {**{i.id: NO for i in screening.CHECKLIST}, **given}


def item(result, key):
    return next(i for i in result.items if i.id == key)


# ---------- the checklist itself ----------

def test_every_question_is_complete_and_ids_are_unique():
    ids = [i.id for i in screening.CHECKLIST]
    assert len(ids) == len(set(ids)) == 35
    for i in screening.CHECKLIST:
        assert i.question.endswith("?"), f"{i.id} is not a question"
        assert i.counts_as_yes, f"{i.id} has no bar for a yes"
        assert i.based_on, f"{i.id} does not say where it comes from"
        assert 1 <= i.weight <= 3


def test_the_weights_add_up_to_what_the_published_checklist_says():
    assert screening.total_points() == 59


def test_the_interview_raises_every_question_on_the_checklist():
    """Ten questions used to be about things the interview never asked, so they
    could only ever read "not asked". Each one now has an interview area."""
    for i in screening.CHECKLIST:
        assert i.asked_in, f"{i.id} is never raised by the interview"
        assert all(a in ProbeArea for a in i.asked_in)
    by_area = lambda a: sorted(i.id for i in screening.CHECKLIST if a in i.asked_in)
    assert by_area(ProbeArea.COMPANY_SETUP) == ["F5", "F6", "F8", "I2"]
    assert by_area(ProbeArea.FUNDING) == ["B3", "B4", "R3"]
    assert by_area(ProbeArea.NEXT_STEPS) == ["R1", "R2", "S5"]


def test_a_tapped_company_fact_is_the_founders_own_words():
    """Tapped options arrive joined with "; ". Each one is something the founder
    chose to say, so it can be quoted as proof like anything they typed."""
    transcript = [Turn(area=ProbeArea.COMPANY_SETUP, question="Which of these are true today?",
                       answer="I work on this full time; The company is registered")]
    out = screening.score(answers(F5=yes("I work on this full time"),
                                  I2=yes("The company is registered"),
                                  F6=yes("Our ownership split is agreed in writing")),
                          PROFILE, transcript)
    assert item(out, "F5").answer == "yes" and item(out, "I2").answer == "yes"
    # Asked about, not ticked, and the model's quote is not in the answer: a no.
    assert item(out, "F6").answer == "no"
    assert item(out, "F8").answer == "no"


def test_every_area_is_sent_to_the_model_exactly_once():
    grouped = [a for names in screening.GROUPS for a in names]
    assert sorted(grouped) == sorted(screening.AREAS)


def test_the_model_is_never_shown_a_weight_or_asked_for_a_number():
    block = screening._questions_block(screening.CHECKLIST)
    assert "weight" not in block.lower()
    # Only the id, the question and the bar: nothing else about an item is sent.
    assert block.count("\n") == 2 * len(screening.CHECKLIST) - 1
    assert "do not score" in screening.SYSTEM.lower()


# ---------- the point of the whole exercise ----------

def test_the_same_answers_always_give_the_same_score():
    raw = answers(N2=yes("I spoke to 14 final-year students"),
                  T2=yes("Two colleges signed a pilot last month."))
    runs = [screening.score(raw, PROFILE, TRANSCRIPT) for _ in range(5)]
    assert len({r.model_dump_json() for r in runs}) == 1


def test_a_yes_needs_the_founders_exact_words():
    out = screening.score(answers(N2=yes("I spoke to 14 final-year students")),
                          PROFILE, TRANSCRIPT)
    n2 = item(out, "N2")
    assert n2.answer == "yes" and n2.points == 3
    assert n2.proof == "I spoke to 14 final-year students"


def test_a_paraphrased_quote_turns_a_yes_into_a_no():
    out = screening.score(answers(N2=yes("The founder interviewed fourteen students")),
                          PROFILE, TRANSCRIPT)
    n2 = item(out, "N2")
    assert n2.answer == "no" and n2.points == 0 and n2.proof == ""
    assert n2.note, "the founder should be told why it did not count"


def test_the_interviewers_own_question_cannot_prove_a_yes():
    out = screening.score(answers(T3=yes("come back to use it again")), PROFILE, TRANSCRIPT)
    assert item(out, "T3").answer == "no"


def test_a_bare_yes_is_not_proof():
    transcript = TRANSCRIPT + [Turn(area=ProbeArea.MOAT, question="Is it hard to copy?", answer="Yes")]
    out = screening.score(answers(S3=yes("Yes")), PROFILE, transcript)
    assert item(out, "S3").answer == "no"


def test_the_model_cannot_set_points_weights_or_the_score():
    raw = answers(N2={"answer": "yes", "quote": "I spoke to 14 final-year students",
                      "points": 99, "weight": 99, "score": 10})
    raw["score"] = {"answer": "yes"}
    out = screening.score(raw, PROFILE, TRANSCRIPT)
    assert item(out, "N2").points == 3 and item(out, "N2").weight == 3
    assert out.earned == 3


def test_anything_other_than_yes_is_a_no():
    out = screening.score(answers(N2={"answer": "probably", "quote": "I spoke to 14 final-year students"}),
                          PROFILE, TRANSCRIPT)
    assert item(out, "N2").answer == "no"


def test_a_long_proof_is_cut_but_stays_verbatim():
    long_answer = "We measured it ourselves. " + "and then we counted again " * 30
    transcript = TRANSCRIPT + [Turn(area=ProbeArea.MARKET_SIZE, question="How big?", answer=long_answer)]
    out = screening.score(answers(M2=yes(long_answer.strip())), PROFILE, transcript)
    proof = item(out, "M2").proof
    assert len(proof) <= screening.MAX_PROOF_CHARS
    assert proof in long_answer


def test_a_number_the_founder_never_said_is_kept_out_of_the_note():
    raw = answers(N2={"answer": "no", "quote": "", "missing": "Speak to 5000 more students."})
    assert "5000" not in item(screening.score(raw, PROFILE, TRANSCRIPT), "N2").note


# ---------- what was never asked ----------

def test_a_question_the_interview_never_raised_is_not_held_against_the_founder():
    out = screening.score(answers(), PROFILE, TRANSCRIPT)
    # Runway and market size each have an interview question, but this run
    # stopped before reaching either.
    assert item(out, "B3").answer == "not_asked"
    assert item(out, "M2").answer == "not_asked"
    # The problem was asked about, so a no there is a real no.
    assert item(out, "N2").answer == "no"
    counted = [i for i in out.items if i.answer in ("yes", "no")]
    assert out.possible == sum(i.weight for i in counted) < screening.total_points()


def test_something_volunteered_still_counts_even_if_nobody_asked():
    transcript = TRANSCRIPT + [Turn(area=ProbeArea.TEAM, question="Anything else on the team?",
                                    answer="We have about eight months of money left.")]
    out = screening.score(answers(B3=yes("eight months of money left")), PROFILE, transcript)
    assert item(out, "B3").answer == "yes" and item(out, "B3").points == 2


def test_an_onboarding_answer_counts_as_the_founders_words():
    out = screening.score(answers(N1=yes("final-year engineering students")), PROFILE, [])
    assert item(out, "N1").answer == "yes"


def test_an_empty_onboarding_field_does_not_count_as_having_been_asked():
    bare = PROFILE.model_copy(update={"team": ""})
    out = screening.score(answers(), bare, [])
    assert item(out, "F1").answer == "not_asked"
    assert item(screening.score(answers(), PROFILE, []), "F1").answer == "no"


def test_a_turn_with_no_answer_does_not_count_as_asked():
    transcript = [Turn(area=ProbeArea.MARKET_SIZE, question="How big?", answer=None)]
    assert item(screening.score(answers(), PROFILE, transcript), "M2").answer == "not_asked"


# ---------- the arithmetic ----------

def test_the_score_is_points_earned_over_points_possible_out_of_ten():
    raw = answers(N2=yes("I spoke to 14 final-year students"),
                  T2=yes("Two colleges signed a pilot last month."))
    out = screening.score(raw, PROFILE, TRANSCRIPT)
    assert out.earned == 6
    assert out.score == round(6 / out.possible * 10, 1)
    assert out.totalPossible == 59
    assert out.yes == 2
    assert out.yes + out.no + out.notAsked + out.notChecked == 35
    assert sum(a.earned for a in out.areas) == out.earned
    assert sum(a.possible for a in out.areas) == out.possible
    assert [a.area for a in out.areas] == screening.AREAS


def test_nothing_scored_is_unavailable_rather_than_a_zero():
    out = screening.score({}, PROFILE, TRANSCRIPT, checked=set())
    assert out.available is False and out.score == 0.0 and out.possible == 0
    assert all(i.answer == "not_checked" for i in out.items)


def test_a_group_whose_call_failed_is_marked_not_checked_and_left_out():
    first = {i.id for i in screening.CHECKLIST if i.area in screening.GROUPS[0]}
    raw = {k: NO for k in first}
    out = screening.score(raw, PROFILE, TRANSCRIPT, checked=first)
    assert out.available is True
    assert out.notChecked == 35 - len(first)
    assert item(out, "F2").answer == "not_checked"
    assert all(i.answer != "not_checked" for i in out.items if i.id in first)


# ---------- build(): the only part that calls the model ----------

def test_build_asks_in_two_calls_and_survives_one_failing(monkeypatch):
    calls: list[str] = []

    async def fake(prompt, **k):
        calls.append(prompt)
        if "\nN1. " in prompt:
            raise RuntimeError("provider down")
        return {"items": [{"id": "f2", "answer": "yes",
                           "quote": "I write the code and my co-founder handles the colleges."},
                          {"id": "F2", "answer": "no"},      # a repeat: the first one wins
                          {"id": "N2", "answer": "yes", "quote": "I spoke to 14 final-year students"},
                          "not a row"]}
    monkeypatch.setattr(screening, "complete_json", fake)

    out = asyncio.run(screening.build(PROFILE, TRANSCRIPT))
    assert len(calls) == 2
    assert item(out, "F2").answer == "yes"
    # N2 belongs to the group whose call failed. An answer for it arriving in the
    # other call is not trusted.
    assert item(out, "N2").answer == "not_checked"
    # A question the second call was given but did not answer is not guessed.
    assert item(out, "F1").answer == "not_checked"


def test_the_prompt_marks_which_words_may_be_quoted():
    block = screening._founder_block(PROFILE, TRANSCRIPT)
    assert "only A can be quoted" in block
    assert "Helps college students find internships" in block
