"""
"What do you mean by that?" deserves an answer.

The rule that matters most here is the quiet one: a request for help is not an
answer, so it must never reach the transcript. If it did, the report could quote
"what do you mean?" as the founder's own words, which breaks the one promise the
product makes.
"""
import pytest
from fastapi.testclient import TestClient

from app import evaluator, explain, questioner
from app.main import app
from app.models import ProbeArea, StartupProfile

client = TestClient(app)

PROFILE = {
    "name": "InternMatch", "oneLiner": "An app that helps college students find internships",
    "stage": "idea", "targetCustomer": "college students", "industry": "education",
}
QUESTION = "If your product did not exist, what would your target customers most likely do instead?"


@pytest.fixture(autouse=True)
def stub(monkeypatch):
    async def fake_eval(question, answer, area, **k):
        from app.models import EvaluatorOutput, Verdict
        asking = "?" in answer and "mean" in answer.lower()
        return EvaluatorOutput(
            verdict=Verdict.UNCLEAR if asking else Verdict.ANSWERED,
            missing="", quote="", followup="", facts="", isQuestion=asking,
        )
    monkeypatch.setattr(evaluator, "evaluate", fake_eval)

    async def fake_explain(prompt, **k):
        return ("It is asking what students do today when they need an internship, "
                "because that is who you have to be better than. For example, they might "
                "ask seniors or scroll LinkedIn. So: what do students do about this now?")
    monkeypatch.setattr(explain, "complete", fake_explain)

    async def fake_question(prompt, **k):
        return {
            "question": "How many students have used it so far, even informally?",
            "options": ["Some have tried it", "Nobody yet"],
        }
    monkeypatch.setattr(questioner, "complete_json", fake_question)


def body(answer: str, help_count: int = 0):
    return {
        "profile": PROFILE,
        "checklist": [{"area": "free_substitute", "label": "Alternatives",
                       "verdict": None, "probeCount": 0}],
        "transcript": [{"area": "free_substitute", "question": QUESTION}],
        "answer": answer,
        "helpCount": help_count,
    }


def test_asking_what_the_question_means_gets_an_explanation():
    r = client.post("/api/interview/turn", json=body("What do you mean by this question?"))
    assert r.status_code == 200
    d = r.json()

    assert d["reply"]["isHelp"] is True
    assert "internship" in d["reply"]["text"].lower()
    assert d["done"] is False


def test_a_request_for_help_never_becomes_an_answer():
    """The anti-fabrication promise depends on this."""
    r = client.post("/api/interview/turn", json=body("Sorry, what do you mean?"))
    d = r.json()

    assert d["reply"]["verdict"] is None, "a question from them is not a verdict on them"
    assert d["checklist"][0]["verdict"] is None
    assert d["checklist"][0]["probeCount"] == 0, "asking for help must not count as a probe"


def test_the_explanation_carries_the_hint_and_the_word_definitions():
    d = client.post("/api/interview/turn", json=body("what do you mean?")).json()
    assert d["reply"]["hint"]
    assert any(t["term"] == "alternative" for t in d["reply"]["terms"])


def test_a_real_answer_is_unaffected():
    d = client.post("/api/interview/turn", json=body("They ask seniors or scroll LinkedIn.")).json()
    assert d["reply"].get("isHelp") in (False, None)
    assert d["checklist"][0]["verdict"] == "answered"


def test_explaining_forever_is_not_allowed():
    """After a few goes our wording is the problem, so reword and move on."""
    d = client.post("/api/interview/turn",
                    json=body("what do you mean?", help_count=explain.MAX_HELP)).json()
    assert d["reply"].get("isHelp") in (False, None)
    assert d["checklist"][0]["probeCount"] == 1, "it falls through to normal handling"


# ---------- the written fallback ----------

def test_the_fallback_explanation_is_usable_without_a_model():
    out = explain.fallback(ProbeArea.FREE_SUBSTITUTE, QUESTION)
    assert len(out.split()) >= 20
    assert QUESTION in out, "it must put the original question back"
    assert "perfectly good answer" in out


@pytest.mark.parametrize("area", list(ProbeArea))
def test_every_area_has_a_usable_fallback_explanation(area):
    out = explain.fallback(area, "Some question?")
    assert len(out.split()) >= 15
