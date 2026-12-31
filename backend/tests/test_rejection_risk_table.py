"""Check risk copy against the fixed screening checklist."""

import ast
import json
import re
from collections import Counter
from pathlib import Path

import pytest


APP = Path(__file__).resolve().parents[1] / "app"
TABLE = APP / "rejection_risk_table.json"
CHECKLIST = APP / "screening.py"
FIELDS = ("checklist_item", "rejection_weight", "risk", "panel_question", "first_fix")
FORBIDDEN = re.compile(r"will get you rejected|will be rejected|will reject|guarantee|definitely", re.I)


def checklist_ids():
    """Read the Item IDs without importing the backend or calling a model."""
    tree = ast.parse(CHECKLIST.read_text(encoding="utf-8"), filename=str(CHECKLIST))
    assignment = next(
        node for node in tree.body
        if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name)
        and node.target.id == "CHECKLIST"
    )
    return [ast.literal_eval(call.args[0]) for call in assignment.value.elts]


def test_rejection_risk_table():
    try:
        data = json.loads(TABLE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        pytest.fail(f"table: valid JSON: {exc}")

    errors = []
    if not isinstance(data, dict):
        pytest.fail("table: top level must be an object")
    for field in ("version", "weights_source", "items"):
        if field not in data or data[field] in (None, "", []):
            errors.append(f"table: missing or empty {field}")

    rows = data.get("items")
    if not isinstance(rows, list):
        pytest.fail("table: items must be a list")

    expected = checklist_ids()
    ids = [row.get("checklist_item") for row in rows if isinstance(row, dict)]
    counts = Counter(ids)
    for item_id in expected:
        if counts[item_id] == 0:
            errors.append(f"{item_id}: missing entry")
        elif counts[item_id] > 1:
            errors.append(f"{item_id}: duplicate entry")
    for item_id in counts.keys() - set(expected):
        errors.append(f"{item_id}: unknown checklist item")

    for index, row in enumerate(rows):
        if not isinstance(row, dict):
            errors.append(f"item at index {index}: entry must be an object")
            continue
        item_id = row.get("checklist_item") or f"item at index {index}"
        for field in FIELDS:
            if field not in row or row[field] is None or row[field] == "":
                errors.append(f"{item_id}: missing or empty {field}")
        weight = row.get("rejection_weight")
        if type(weight) is not int or not 1 <= weight <= 5:
            errors.append(f"{item_id}: rejection_weight must be a whole number from one to five")
        for field, limit in (("risk", 15), ("panel_question", 20), ("first_fix", 20)):
            value = row.get(field)
            if not isinstance(value, str) or not value.strip():
                errors.append(f"{item_id}: {field} must be nonempty text")
                continue
            if len(value.split()) > limit:
                errors.append(f"{item_id}: {field} exceeds {limit} words")
            if any(ch.isdigit() for ch in value):
                errors.append(f"{item_id}: {field} contains a digit")
            if FORBIDDEN.search(value):
                errors.append(f"{item_id}: {field} contains a forbidden promise")
        question = row.get("panel_question")
        if isinstance(question, str) and not question.rstrip().endswith("?"):
            errors.append(f"{item_id}: panel_question must end with a question mark")

    assert not errors, "\n" + "\n".join(errors)
