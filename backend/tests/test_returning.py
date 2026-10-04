"""
The returning founder.

This is where the memory stops being a filing cabinet. The claim is that the
product maintains a long-term representation and reasons over it; these tests pin
the three things that have to be true for that to be honest:

  - it says plainly what it remembers, so the memory is visible
  - it asks what CHANGED rather than asking again from a blank sheet
  - it never treats a remembered answer as a current one
"""
import asyncio
import jwt
import pytest
from fastapi.testclient import TestClient

from app import db, memory, questioner
from app.config import get_settings
from app.main import app
from app.models import ProbeArea, StartupProfile

client = TestClient(app)
SECRET = "test-secret-not-a-real-one"

PROFILE = {
    "name": "InternMatch", "oneLiner": "Helps college students find internships",
    "stage": "idea", "targetCustomer": "final-year students", "industry": "education",
}

RECALLED = {
    "sessionCount": 2,
    "lastKnownFacts": [
        {"area": "customer_specificity", "fact": "final-year CSE students", "is_unknown": False},
        {"area": "pricing", "fact": None, "is_unknown": True},
    ],
    "openCommitments": [
        {"id": "c-1", "text": "Speak to ten students outside your own course"},
        {"id": "c-2", "text": "Count final-year students in your college"},
    ],
    "pivots": [{"pivot_reason": "colleges have the budget, students do not"}],
    "reports": [{"overall": 5.8}, {"overall": 4.2}],
    "versions": [], "sessions": [], "scores": [], "customerEvidence": [],
    "unknownCount": 1,
}


def token(uid="u-1"):
    return jwt.encode({"sub": uid, "email": "u@example.com", "aud": "authenticated"},
                      SECRET, algorithm="HS256")


@pytest.fixture(autouse=True)
def stub(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "supabase_url", "https://example.supabase.co")
    monkeypatch.setattr(s, "supabase_anon_key", "anon")
    monkeypatch.setattr(s, "supabase_jwt_secret", SECRET)

    captured: dict = {}

    async def fake_question(prompt, **k):
        captured["prompt"] = prompt
        return {"question": "You said final-year CSE students last time. Is that still who it is for?",
                "options": ["Still the same", "It has changed"]}
    monkeypatch.setattr(questioner, "complete_json", fake_question)
    return captured


def _start(monkeypatch, recalled=RECALLED, startup_id="st-1", signed_in=True):
    async def fake_recall(who, sid):
        return recalled
    monkeypatch.setattr(memory, "recall", fake_recall)
    monkeypatch.setattr(db, "configured", lambda: True)

    body = {"profile": PROFILE, "depth": "full"}
    if startup_id:
        body["startupId"] = startup_id
    headers = {"Authorization": f"Bearer {token()}"} if signed_in else {}
    return client.post("/api/interview/start", json=body, headers=headers)


# ---------- the memory is visible ----------

def test_a_returning_founder_is_told_what_is_remembered(monkeypatch):
    """A memory nobody can see is indistinguishable from no memory."""
    r = _start(monkeypatch)
    assert r.status_code == 200
    d = r.json()

    assert d["sessionCount"] == 2
    note = d["remembered"]
    assert "spoken 2 times" in note
    assert "colleges have the budget" in note, "the pivot reason should be surfaced"
    assert "pricing" in note, "what they did not know should be named"
    assert "5.8" in note and "4.2" in note, "the score movement should be shown"


def test_a_first_time_founder_gets_no_memory_note(monkeypatch):
    r = _start(monkeypatch, recalled={"sessionCount": 0})
    d = r.json()
    assert d["remembered"] == ""
    assert d["sessionCount"] == 0
    assert d["openCommitments"] == []


def test_open_commitments_come_back_so_they_can_be_asked_about(monkeypatch):
    """"Last time you said you would speak to ten students. Did you?" — the
    question a chatbot structurally cannot ask."""
    d = _start(monkeypatch).json()
    texts = [c["text"] for c in d["openCommitments"]]
    assert "Speak to ten students outside your own course" in texts
    assert all(c["id"] for c in d["openCommitments"])


# ---------- it asks what changed ----------

def test_the_remembered_answer_reaches_the_question_writer(monkeypatch, stub):
    d = _start(monkeypatch).json()
    prompt = stub["prompt"]
    assert "FROM EARLIER SESSIONS" in prompt
    assert "final-year CSE students" in prompt


def test_a_remembered_area_is_marked_known_but_never_answered(monkeypatch):
    """The distinction the whole design rests on. Marking it answered would skip
    the area, and a startup three months on is exactly where the old answer may
    no longer hold. So we remember, then we check."""
    d = _start(monkeypatch).json()
    by_area = {c["area"]: c for c in d["checklist"]}

    customer = by_area["customer_specificity"]
    assert customer["known"].startswith("last time:")
    assert "final-year CSE students" in customer["known"]
    assert customer["verdict"] is None, "a remembered answer is not a current answer"
    assert customer["probeCount"] == 0


def test_an_area_with_nothing_remembered_is_left_clean(monkeypatch):
    d = _start(monkeypatch).json()
    by_area = {c["area"]: c for c in d["checklist"]}
    assert by_area["moat"]["known"] == ""


# ---------- it degrades safely ----------

def test_signed_out_still_starts_an_interview(monkeypatch):
    r = _start(monkeypatch, signed_in=False)
    assert r.status_code == 200
    assert r.json()["remembered"] == ""


def test_no_startup_id_means_a_fresh_interview(monkeypatch):
    r = _start(monkeypatch, startup_id=None)
    assert r.status_code == 200
    assert r.json()["sessionCount"] == 0


def test_a_failed_memory_lookup_never_blocks_the_interview(monkeypatch):
    """Signing in must not make the product worse than not signing in."""
    async def boom(who, sid):
        raise RuntimeError("database unreachable")
    monkeypatch.setattr(memory, "recall", boom)
    monkeypatch.setattr(db, "configured", lambda: True)

    r = client.post("/api/interview/start",
                    json={"profile": PROFILE, "startupId": "st-1"},
                    headers={"Authorization": f"Bearer {token()}"})
    assert r.status_code == 200
    assert r.json()["remembered"] == ""


# ---------- the seeding helper on its own ----------

def test_seed_checklist_does_not_mutate_the_input():
    from app import engine
    cl = engine.fresh_checklist("quick")
    before = [c.model_dump() for c in cl]
    memory.seed_checklist(cl, RECALLED)
    assert [c.model_dump() for c in cl] == before


def test_welcome_back_is_empty_without_history():
    assert memory.welcome_back({}) == ""
    assert memory.welcome_back({"sessionCount": 0}) == ""


def test_welcome_back_promises_not_to_start_over():
    note = memory.welcome_back({"sessionCount": 1, "lastKnownFacts": [], "reports": []})
    assert "rather than starting over" in note
