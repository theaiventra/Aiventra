"""
Checks the hand-worked sample cases in tests/rejection_cases.

Each case file lists a founder's checklist marks and the three risks (at most)
the rejection engine must pick. This test re-works every answer with its own
copy of the rule and fails if a case disagrees. It imports nothing from the
application, so it checks the cases themselves, not the engine.
"""
import json
from pathlib import Path

import pytest

CASES = Path(__file__).parent / "rejection_cases"
TABLE = CASES / "sample_table.json"
MARKS = {"yes", "partly", "no"}
FACTOR = {"no": 1.0, "partly": 0.5}


def _case_files() -> list[Path]:
    return sorted(CASES.glob("case_*.json"))


def _load(path: Path) -> dict:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        pytest.fail(f"{path.name} is not valid JSON: {e}")


def reference_select(marks: list[dict], table: dict, transcript: str) -> list[dict]:
    """The rule, written out again on purpose, independent of app/rejection.py."""
    position = {e["checklist_item"]: i for i, e in enumerate(table["items"])}
    weight = {e["checklist_item"]: e["rejection_weight"] for e in table["items"]}

    scored = []
    for m in marks:
        item, mark = m["checklist_item"], m["mark"]
        if mark == "yes" or item not in position:
            continue
        scored.append((weight[item] * FACTOR[mark], position[item], item, m["quote"]))

    scored.sort(key=lambda row: (-row[0], row[1]))

    result = []
    for rank, (_, _, item, quote) in enumerate(scored[:3], start=1):
        kept = quote if isinstance(quote, str) and quote in transcript else None
        result.append({"rank": rank, "checklist_item": item, "founder_quote": kept})
    return result


def test_there_are_case_files_and_a_table():
    assert TABLE.exists(), "rejection_cases/sample_table.json is missing"
    assert _case_files(), "rejection_cases has no case_*.json files"


@pytest.mark.parametrize("path", _case_files(), ids=lambda p: p.name)
def test_case_format(path):
    case = _load(path)
    for key in ("name", "what_it_checks", "transcript", "marks", "expected"):
        assert key in case, f"{path.name}: missing '{key}'"

    for i, m in enumerate(case["marks"]):
        for key in ("checklist_item", "mark", "quote"):
            assert key in m, f"{path.name}: mark {i} is missing '{key}'"
        assert m["mark"] in MARKS, f"{path.name}: mark {i} has mark {m['mark']!r}"
        assert m["quote"] is None or isinstance(m["quote"], str), (
            f"{path.name}: mark {i} quote must be text or null")

    expected = case["expected"]
    assert isinstance(expected, list) and len(expected) <= 3, (
        f"{path.name}: expected must be a list of 0 to 3 entries")
    for i, e in enumerate(expected):
        for key in ("rank", "checklist_item", "founder_quote"):
            assert key in e, f"{path.name}: expected entry {i} is missing '{key}'"
    assert [e["rank"] for e in expected] == list(range(1, len(expected) + 1)), (
        f"{path.name}: ranks must be 1, 2, 3 in order")


@pytest.mark.parametrize("path", _case_files(), ids=lambda p: p.name)
def test_case_matches_the_rule(path):
    table = _load(TABLE)
    case = _load(path)
    got = reference_select(case["marks"], table, case["transcript"])
    want = [{"rank": e["rank"], "checklist_item": e["checklist_item"],
             "founder_quote": e["founder_quote"]} for e in case["expected"]]
    assert got == want, (
        f"{path.name}: expected list does not match the rule.\n"
        f"  rule gives: {json.dumps(got, indent=2)}\n"
        f"  case says:  {json.dumps(want, indent=2)}")
