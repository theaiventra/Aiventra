"""
The rejection risks: at most three reasons a selection panel is likely to say
no, picked by a fixed rule from the screening checklist marks.

What these tests pin:
  - the same marks always give the same risks, in the same order
  - "no" outranks "partly" at equal weight, and a tie follows the table file
  - the wording is the table's, and a quote is the founder's exact words or nothing
  - the block is off unless SHOW_REJECTION_BLOCK is on, and can never fail a report
  - the investor side never receives it, and older reports still load

No model, no network.
"""
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import rejection, report_integrity, screening
from app.config import get_settings
from app.main import app
from app.models import ProbeArea, RejectionRisk, Report, StartupProfile, Turn
from app.verify import strip_unsupported_claims

# The model stubs and the fake database the other API tests already use.
from tests.test_api import PROFILE, reset_rate_limiter, stub_models  # noqa: F401
from tests.test_marketplace import STARTUP, fake, publish  # noqa: F401

client = TestClient(app)
CASES = Path(__file__).parent / "rejection_cases"


def entry(item: str, weight: int) -> dict:
    return {"checklist_item": item, "rejection_weight": weight,
            "risk": f"Risk for {item}.", "panel_question": f"Question for {item}?",
            "first_fix": f"Fix for {item}."}


# Five entries. C and D share a weight, so their order in this file is the tie-break.
TABLE = {"version": 7, "weights_source": "test", "items": [
    entry("A", 5), entry("B", 4), entry("C", 3), entry("D", 3), entry("E", 1),
]}

SAID = "everyone needs this. I asked four shop owners last month."


def mark(item: str, value: str, quote=None) -> dict:
    return {"checklist_item": item, "mark": value, "quote": quote}


def picked(marks, table=TABLE, said=SAID) -> list[str]:
    return [r.checklist_item for r in rejection.select(marks, table, said)]


# ---------- the selection rule ----------

def test_the_same_marks_twice_give_the_same_three_risks():
    marks = [mark("E", "no"), mark("C", "partly"), mark("A", "no"), mark("B", "no"), mark("D", "no")]
    first = rejection.select(marks, TABLE, SAID)
    assert first == rejection.select(marks, TABLE, SAID)
    assert [r.checklist_item for r in first] == ["A", "B", "D"]
    assert [r.rank for r in first] == [1, 2, 3]
    # The order the marks arrive in changes nothing.
    assert first == rejection.select(list(reversed(marks)), TABLE, SAID)


def test_no_outranks_partly_at_equal_weight():
    assert picked([mark("C", "partly"), mark("D", "no")]) == ["D", "C"]


def test_a_tie_follows_the_order_of_the_table_file():
    assert picked([mark("D", "no"), mark("C", "no")]) == ["C", "D"]
    assert picked([mark("D", "partly"), mark("C", "partly")]) == ["C", "D"]


def test_partly_counts_for_half_the_weight():
    # A partly is 2.5, below B's 4 and C's 3.
    assert picked([mark("A", "partly"), mark("B", "no"), mark("C", "no")]) == ["B", "C", "A"]


def test_two_failing_items_give_two_risks():
    assert picked([mark("A", "yes"), mark("B", "no"), mark("E", "partly")]) == ["B", "E"]


def test_no_failing_items_give_an_empty_list():
    assert rejection.select([mark("A", "yes"), mark("B", "yes")], TABLE, SAID) == []
    assert rejection.select([], TABLE, SAID) == []


def test_an_item_missing_from_the_table_is_skipped():
    assert picked([mark("ZZ", "no"), mark("E", "no")]) == ["E"]


def test_an_item_never_asked_or_never_checked_is_not_a_risk():
    assert picked([mark("A", "not_asked"), mark("B", "not_checked"), mark("C", "no")]) == ["C"]


def test_the_wording_is_copied_from_the_table_as_written():
    risk = rejection.select([mark("B", "no")], TABLE, SAID)[0]
    assert risk.model_dump() == {
        "rank": 1, "checklist_item": "B", "risk": "Risk for B.", "founder_quote": None,
        "panel_question": "Question for B?", "first_fix": "Fix for B.",
    }


def test_the_output_has_exactly_the_agreed_fields():
    """The frontend is built against this shape. Do not rename a field."""
    assert list(RejectionRisk.model_fields) == [
        "rank", "checklist_item", "risk", "founder_quote", "panel_question", "first_fix"]


# ---------- the founder's quote ----------

def test_an_exact_piece_of_the_transcript_is_kept_as_the_quote():
    risk = rejection.select([mark("A", "no", "everyone needs this")], TABLE, SAID)[0]
    assert risk.founder_quote == "everyone needs this"


@pytest.mark.parametrize("quote", [
    "everybody needs this",        # a paraphrase
    "Everyone needs this",         # the right words in the wrong case
    "everyone  needs this",        # the right words with different spacing
    "", "   ", None, 15,
])
def test_a_quote_that_is_not_in_the_transcript_becomes_null(quote):
    assert rejection.select([mark("A", "no", quote)], TABLE, SAID)[0].founder_quote is None


# ---------- the switch, and never breaking the report ----------

def test_switch_off_gives_an_empty_list(monkeypatch):
    monkeypatch.delenv(rejection.SWITCH, raising=False)
    assert rejection.build([mark("N2", "no")], SAID) == ([], None)
    monkeypatch.setenv(rejection.SWITCH, "off")
    assert rejection.build([mark("N2", "no")], SAID) == ([], None)


def test_switch_on_gives_the_risks_and_the_table_version(monkeypatch):
    monkeypatch.setenv(rejection.SWITCH, "on")
    risks, version = rejection.build([mark("N2", "no")], SAID)
    assert [r.checklist_item for r in risks] == ["N2"]
    assert version == rejection.load_table()["version"]


@pytest.mark.parametrize("broken", ["{not json", "[]", '{"version": 1, "items": [{}]}',
                                    '{"items": []}'])
def test_an_error_inside_the_engine_gives_an_empty_list(monkeypatch, tmp_path, broken):
    monkeypatch.setenv(rejection.SWITCH, "on")
    bad = tmp_path / "rejection_risk_table.json"
    bad.write_text(broken, encoding="utf-8")
    monkeypatch.setattr(rejection, "TABLE_PATH", bad)
    assert rejection.build([mark("N2", "no")], SAID) == ([], None)
    monkeypatch.setattr(rejection, "TABLE_PATH", tmp_path / "missing.json")
    assert rejection.build([mark("N2", "no")], SAID) == ([], None)


# ---------- the report, end to end ----------

TRANSCRIPT = [{"area": "problem_evidence", "question": "Q1",
               "answer": "I spoke to 15 founders. Two of them lose a day a month to it.",
               "verdict": "answered"}]


def _report() -> dict:
    r = client.post("/api/report", json={"profile": PROFILE, "transcript": TRANSCRIPT,
                                         "checklist": []})
    assert r.status_code == 200, r.text
    return r.json()


@pytest.fixture
def switched_on(monkeypatch, tmp_path):
    """The switch on, a table that covers the items this interview raises, and a
    model that marks them. PROFILE fills the customer, one-liner and team fields,
    so N1, S1 and F1 count as raised; the one answer raises N2 and N4."""
    monkeypatch.setenv(rejection.SWITCH, "on")
    table = tmp_path / "rejection_risk_table.json"
    table.write_text(json.dumps({"version": 3, "items": [
        entry("N4", 4), entry("N1", 4), entry("S1", 2), entry("F1", 1), entry("T2", 9),
    ]}), encoding="utf-8")
    monkeypatch.setattr(rejection, "TABLE_PATH", table)

    async def marked_json(prompt, system="", **k):
        assert system == screening.SYSTEM_MARKED
        answers = {
            "N2": {"answer": "yes", "quote": "I spoke to 15 founders."},
            # part of the way there, in the founder's own words
            "N4": {"answer": "no", "partly": True, "quote": "Two of them lose a day a month to it."},
            # partly, but with words the founder never said: stays a no, quote dropped
            "S1": {"answer": "no", "partly": True, "quote": "It saves founders a month."},
        }
        return {"items": [{"id": i.id, "answer": "no", "quote": "", "missing": "Not said.",
                           **answers.get(i.id, {})}
                          for i in screening.CHECKLIST if f"\n{i.id}. " in prompt]}
    monkeypatch.setattr(screening, "complete_json", marked_json)


def test_a_report_carries_no_risks_while_the_switch_is_off(monkeypatch):
    monkeypatch.delenv(rejection.SWITCH, raising=False)
    report = _report()
    assert report["rejection_risks"] == []
    assert report["rejection_table_version"] is None


def test_the_model_is_sent_the_old_prompt_while_the_switch_is_off(monkeypatch):
    """Off must mean off: the screening calls are exactly what they were."""
    monkeypatch.delenv(rejection.SWITCH, raising=False)
    seen = []

    async def spy(prompt, system="", max_tokens=0, **k):
        seen.append((system, max_tokens))
        return {"items": []}
    monkeypatch.setattr(screening, "complete_json", spy)
    _report()
    assert seen == [(screening.SYSTEM, 2600)] * len(screening.GROUPS)
    assert "partly" not in screening.SYSTEM
    assert "partly" in screening.SYSTEM_MARKED and screening.SYSTEM_MARKED != screening.SYSTEM


def test_a_report_carries_the_risks_when_the_switch_is_on(switched_on):
    report = _report()
    # N1 is a no at weight 4; N4 is a partly at 4, so 2; S1 is a no at 2 and
    # comes after N4 in the table; F1 is a no at 1 and misses the cut. T2 was
    # never raised in this interview, so its weight of 9 counts for nothing.
    assert [(r["rank"], r["checklist_item"]) for r in report["rejection_risks"]] == [
        (1, "N1"), (2, "N4"), (3, "S1")]
    assert report["rejection_risks"][1] == {
        "rank": 2, "checklist_item": "N4", "risk": "Risk for N4.",
        "founder_quote": "Two of them lose a day a month to it.",
        "panel_question": "Question for N4?", "first_fix": "Fix for N4.",
    }
    assert report["rejection_risks"][2]["founder_quote"] is None
    assert report["rejection_table_version"] == 3


def test_the_same_answers_give_the_same_risks_on_a_second_run(switched_on):
    assert _report()["rejection_risks"] == _report()["rejection_risks"]


def test_every_quote_is_in_the_founders_own_answers(switched_on):
    said = " ".join(t["answer"] for t in TRANSCRIPT)
    quotes = [r["founder_quote"] for r in _report()["rejection_risks"] if r["founder_quote"]]
    assert quotes and all(q in said for q in quotes)


def test_the_marks_do_not_change_the_screening_score(switched_on, monkeypatch):
    """A partly is still a no on the screening checklist."""
    on = _report()["screening"]
    by_id = {i["id"]: i for i in on["items"]}
    assert by_id["N4"]["answer"] == "no" and by_id["N4"]["points"] == 0
    assert by_id["N4"]["proof"] == ""
    assert (on["yes"], on["earned"]) == (1, 3)


def test_an_error_inside_the_engine_never_costs_the_report(switched_on, monkeypatch):
    def boom(*a, **k):
        raise RuntimeError("table is broken")
    monkeypatch.setattr(rejection, "select", boom)
    report = _report()
    assert report["rejection_risks"] == []
    assert report["overall"] > 0 and report["screening"]["available"] is True


def test_a_failed_screening_call_gives_an_empty_list(switched_on, monkeypatch):
    async def broken(*a, **k):
        raise RuntimeError("model down")
    monkeypatch.setattr(screening, "complete_json", broken)
    assert _report()["rejection_risks"] == []


# ---------- saved reports and old reports ----------

def test_a_saved_report_without_the_field_still_loads(switched_on):
    old = _report()
    del old["rejection_risks"], old["rejection_table_version"]
    report = Report.model_validate(old)
    assert report.rejection_risks == [] and report.rejection_table_version is None


def test_a_report_signed_before_today_still_verifies(monkeypatch):
    monkeypatch.delenv(rejection.SWITCH, raising=False)
    monkeypatch.setattr(get_settings(), "report_signing_secret", "s" * 40)
    old = _report()
    del old["rejection_risks"], old["rejection_table_version"]
    assert old["signature"]
    assert report_integrity.status(old) == "verified"
    assert report_integrity.status(Report.model_validate(old)) == "verified"


def test_the_block_and_the_table_version_are_stored_with_the_report(switched_on, monkeypatch):
    """What is saved is the block itself, so editing the table later cannot
    rewrite a report that already exists."""
    monkeypatch.setattr(get_settings(), "report_signing_secret", "s" * 40)
    fresh = _report()
    stored = Report.model_validate(fresh).model_dump(mode="json")
    assert stored["rejection_risks"] == fresh["rejection_risks"]
    assert stored["rejection_table_version"] == 3
    assert report_integrity.status(stored) == "verified"

    rejection.TABLE_PATH.write_text(json.dumps({"version": 4, "items": [entry("N1", 1)]}),
                                    encoding="utf-8")
    reloaded = Report.model_validate(stored)
    assert [r.risk for r in reloaded.rejection_risks] == ["Risk for N1.", "Risk for N4.", "Risk for S1."]
    assert reloaded.rejection_table_version == 3


# ---------- the investor side ----------

def test_the_investor_view_has_an_empty_list(fake, switched_on):  # noqa: F811
    publish(fake)
    risks = [entry("N1", 4) | {"rank": 1, "founder_quote": "everyone needs this"}]
    fake.rows("reports")[0]["body"].update(rejection_risks=risks, rejection_table_version=3)

    r = client.get(f"/api/investor/startups/{STARTUP}")
    assert r.status_code == 200, r.text
    assert r.json()["report"]["rejection_risks"] == []
    assert "everyone needs this" not in r.text and "Risk for N1." not in r.text
    assert r.json()["report"]["overall"] == 7.4
    # The founder's own stored copy is untouched.
    assert fake.rows("reports")[0]["body"]["rejection_risks"] == risks


def test_browsing_cards_never_carry_the_block(fake):  # noqa: F811
    publish(fake)
    fake.rows("reports")[0]["body"]["rejection_risks"] = [entry("N1", 4) | {"rank": 1}]
    r = client.get("/api/investor/startups")
    assert r.status_code == 200 and "Risk for N1." not in r.text


def test_an_old_report_still_opens_on_the_investor_side(fake):  # noqa: F811
    publish(fake)
    r = client.get(f"/api/investor/startups/{STARTUP}")
    assert r.status_code == 200 and r.json()["report"]["rejection_risks"] == []


# ---------- the table file ----------

def test_the_table_file_is_inside_a_folder_the_dockerfile_copies():
    """Rule 7. The image is built from backend/ and copies app/ and nothing else."""
    assert rejection.TABLE_PATH.name == "rejection_risk_table.json"
    assert rejection.TABLE_PATH.parent.name == "app" and rejection.TABLE_PATH.is_file()
    dockerfile = (rejection.TABLE_PATH.parent.parent / "Dockerfile").read_text(encoding="utf-8")
    assert "COPY app ./app" in dockerfile


def test_every_table_entry_names_a_real_checklist_item():
    table = rejection.load_table()
    assert isinstance(table["version"], int)
    ids = [e["checklist_item"] for e in table["items"]]
    assert ids and len(ids) == len(set(ids))
    assert set(ids) <= set(screening.BY_ID), "an entry the checklist does not have can never be picked"


def test_block_text_passes_the_figure_guard_unchanged():
    """The guard strips any sentence with a figure the founder never said. The
    table has no digits, so there is nothing for it to strip, whatever was said."""
    for e in rejection.load_table()["items"]:
        for field in ("risk", "panel_question", "first_fix"):
            assert not any(ch.isdigit() for ch in e[field]), f"{e['checklist_item']} {field} has a digit"
            assert strip_unsupported_claims(e[field], "") == e[field]


def test_selected_risks_pass_the_figure_guard_unchanged():
    table = rejection.load_table()
    marks = [mark(e["checklist_item"], "no") for e in table["items"]]
    for risk in rejection.select(marks, table, ""):
        for text in (risk.risk, risk.panel_question, risk.first_fix):
            assert strip_unsupported_claims(text, "") == text


# ---------- the marks the engine is fed ----------

P = StartupProfile(name="InternMatch", oneLiner="Helps students find internships",
                   targetCustomer="final-year students", team="Two founders")
T = [Turn(area=ProbeArea.PROBLEM_EVIDENCE, question="How do you know?",
          answer="I spoke to four students. Everyone needs this.")]


def _marks(raw: dict) -> dict:
    full = {i.id: {"answer": "no", "quote": ""} for i in screening.CHECKLIST} | raw
    result = screening.score(full, P, T)
    return {m["checklist_item"]: m
            for m in screening.marks(full, result, "I spoke to four students. Everyone needs this.")}


def test_every_scored_item_carries_its_id_its_mark_and_the_quote():
    marks = _marks({"N2": {"answer": "no", "partly": True, "quote": "I spoke to four students."},
                    "N4": {"answer": "no", "partly": False, "quote": "Everyone needs this."},
                    "N1": {"answer": "yes", "quote": "final-year students"}})
    assert marks["N2"] == {"checklist_item": "N2", "mark": "partly", "quote": "I spoke to four students."}
    assert marks["N4"] == {"checklist_item": "N4", "mark": "no", "quote": "Everyone needs this."}
    assert marks["N1"]["mark"] == "yes"
    assert all(set(m) == {"checklist_item", "mark", "quote"} for m in marks.values())


def test_a_partly_without_the_founders_exact_words_is_a_no():
    marks = _marks({"N2": {"answer": "no", "partly": True, "quote": "I spoke to 4 students."},
                    "N4": {"answer": "no", "partly": True, "quote": ""}})
    assert marks["N2"] == {"checklist_item": "N2", "mark": "no", "quote": None}
    assert marks["N4"]["mark"] == "no"


def test_a_yes_the_gate_refused_is_a_no_and_never_a_partly():
    marks = _marks({"N2": {"answer": "yes", "partly": True, "quote": "I spoke to ten students."}})
    assert marks["N2"] == {"checklist_item": "N2", "mark": "no", "quote": None}


def test_an_item_the_interview_never_raised_gets_no_mark():
    marks = _marks({})
    assert "T2" not in marks and "N2" in marks


# ---------- Janvi's worked cases ----------

def _case_files() -> list[Path]:
    return sorted(CASES.glob("case_*.json"))


@pytest.mark.skipif(not _case_files(), reason="tests/rejection_cases is not merged yet")
@pytest.mark.parametrize("path", _case_files() or [None], ids=lambda p: p.name if p else "none")
def test_the_engine_gives_the_expected_risks_for_every_case(path):
    table = json.loads((CASES / "sample_table.json").read_text(encoding="utf-8"))
    case = json.loads(path.read_text(encoding="utf-8"))
    got = rejection.select(case["marks"], table, case["transcript"])
    assert [{"rank": r.rank, "checklist_item": r.checklist_item, "founder_quote": r.founder_quote}
            for r in got] == [
        {"rank": e["rank"], "checklist_item": e["checklist_item"],
         "founder_quote": e.get("founder_quote")} for e in case["expected"]]
