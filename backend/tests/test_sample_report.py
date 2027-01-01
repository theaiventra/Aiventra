"""
The sample report at /report/aiventra shows a screening checklist and three
rejection risks. They are generated, not hand-written, so the sample is what
the engine really gives for its sample interview.

This pins that the committed file is still what the code produces. If the
checklist, the risk table or the rule changes, run:

    python backend/scripts/sample_report/build.py
"""
import importlib.util
import json
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]
SCRIPT = BACKEND / "scripts" / "sample_report" / "build.py"
COMMITTED = BACKEND.parent / "frontend" / "lib" / "report-mock-screening.json"

pytestmark = pytest.mark.skipif(not COMMITTED.exists(), reason="the frontend is not checked out here")


def _builder():
    spec = importlib.util.spec_from_file_location("sample_report_build", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_the_committed_sample_is_what_the_engine_gives():
    assert COMMITTED.read_text(encoding="utf-8") == _builder().render(), (
        "run: python backend/scripts/sample_report/build.py")


def test_the_sample_shows_three_risks_and_a_scored_checklist():
    data = json.loads(COMMITTED.read_text(encoding="utf-8"))
    assert [r["rank"] for r in data["rejection_risks"]] == [1, 2, 3]
    screening = data["screening"]
    assert screening["available"] is True
    assert screening["yes"] + screening["no"] == len(screening["items"]), "every question was asked"


def test_every_quote_in_the_sample_is_in_the_sample_interview():
    build = _builder()
    said = " ".join([build.PROFILE.oneLiner, build.PROFILE.targetCustomer, build.PROFILE.team]
                    + [answer for _, _, answer in build.INTERVIEW])
    data = json.loads(COMMITTED.read_text(encoding="utf-8"))
    quotes = [i["proof"] for i in data["screening"]["items"] if i["proof"]]
    quotes += [r["founder_quote"] for r in data["rejection_risks"] if r["founder_quote"]]
    assert quotes and all(q in said for q in quotes)
