"""
End-to-end API tests with the model layer stubbed.

No API keys, no network. This exercises the real routing, validation, engine and
verification gates — everything except the provider call itself.
"""
import json
import pytest
from fastapi.testclient import TestClient


def _weasyprint_available() -> bool:
    """WeasyPrint needs the GTK runtime, which is absent on a stock Windows box.
    The Docker image installs it, so this passes in CI and on Render."""
    try:
        import weasyprint  # noqa: F401
        return True
    except Exception:
        return False


requires_weasyprint = pytest.mark.skipif(
    not _weasyprint_available(),
    reason="WeasyPrint not loadable here (GTK runtime missing). PDF export still works on Render.",
)

from app import analyst, evaluator, investor, pitch, questioner
from app.main import app

client = TestClient(app)

PROFILE = {
    "name": "Aiventra",
    "oneLiner": "An AI startup consultant that interviews founders.",
    "industry": "B2B SaaS", "stage": "idea",
    "targetCustomer": "Pre-seed founders", "team": "Solo", "country": "India",
}


@pytest.fixture(autouse=True)
def stub_models(monkeypatch):
    async def fake_question(*a, **k):
        return "What problem are you solving, and how do you know it is real?"
    monkeypatch.setattr(questioner, "complete", fake_question)

    async def fake_eval_json(prompt, **k):
        # Mark anything short and adjectival as vague; otherwise answered.
        answer = prompt.split("FOUNDER'S ANSWER:")[-1].split("Judge the answer")[0].strip()
        if "a lot" in answer.lower() or len(answer) < 25:
            return {"verdict": "vague", "missing": "no number given",
                    "quote": answer[:20], "followup": "Give me the number."}
        return {"verdict": "answered", "missing": "", "quote": "", "followup": ""}
    monkeypatch.setattr(evaluator, "complete_json", fake_eval_json)

    async def fake_analyst_json(prompt, **k):
        if "SHORT interview" in prompt:
            return {
                "overall": 4.4,
                "verdict": "Plausible idea, no evidence",
                # deliberately fabricates 90000 — the gate must strip it
                "summary": "An AI consultant for founders. Projected 90000 users next year.",
                "scores": [{"key": k_, "score": 4.0, "note": "thin"} for k_ in
                           ["problem", "customer", "competition", "model", "readiness"]],
                "strengths": ["Ships fast"], "weaknesses": ["No evidence"],
                "biggestRisk": "Free substitute", "riskWhy": "ChatGPT does this.",
                "nextStep": "Run the comparison this week.",
            }
        if "Score this startup" in prompt:
            return {
                "overall": 4.9,
                # deliberately fabricates 90000 — the gate must strip it
                "headline": "The problem is unevidenced. Projected 90000 users next year.",
                "scores": [{"key": k_, "score": 4.5, "reason": "Thin evidence.",
                            "confidence": "high", "detail": "Nothing was established.",
                            "evidence": "0 interviews"} for k_ in
                           ["problem", "market", "competition", "model", "gtm", "product", "team", "readiness"]],
                "executive": {"strengths": ["Strong technical execution."],
                              "risks": ["No customer evidence."],
                              "nextSteps": ["Talk to five founders."]},
            }
        if '"problem"' in prompt and '"market"' in prompt:
            return {
                "problem": {"statement": "Founders cannot prepare.",
                            "urgency": {"level": "High", "body": "Costly when it happens.", "tone": "good"},
                            "frequency": {"level": "Low", "body": "Episodic.", "tone": "risk"},
                            "evidenceStrength": {"level": "None", "body": "No interviews.", "tone": "risk"},
                            "alternatives": [{"name": "ChatGPT", "body": "Free.", "tone": "risk"}],
                            "recommendations": ["Interview 15 founders."]},
                "market": [{"key": k_, "label": k_, "metric": "x", "headline": "h", "body": "b", "tone": "caution"}
                           for k_ in ["size", "growth", "audience", "trends", "opportunity", "risks"]],
            }
        if '"competitors"' in prompt:
            return {
                "competitors": [{"name": "ChatGPT", "type": "substitute", "position": "Free default",
                                 "strengths": "Free.", "weaknesses": "Accepts first answer.",
                                 "differentiation": "Persistent follow-up.", "opportunity": "Test it.",
                                 "threat": "critical"}],
                "businessModel": {"revenue": "Subscription.", "pricing": "Untested.", "margins": "Unmeasured.",
                                  "scalability": "Good.", "recurring": "Weak.",
                                  "risks": ["Episodic need."], "recommendations": ["Try per-report."]},
                "gtm": {"channels": [{"name": "Campus", "body": "Warm.", "tone": "good"}],
                        "acquisition": "Conversations.", "sales": "Founder-led.",
                        "marketing": "None.", "earlyAdopters": "Student founders.",
                        "recommendations": ["Five sessions."]},
            }
        if '"risks"' in prompt and '"swot"' in prompt:
            return {
                "risks": [{"title": "Free substitute", "severity": "critical",
                           "description": "ChatGPT does this.", "whyItMatters": "Terminal.",
                           "mitigation": "Run the comparison."}],
                "swot": {"strengths": ["Ships fast"], "weaknesses": ["No evidence"],
                         "opportunities": ["Accelerators"], "threats": ["Frontier models"]},
            }
        return {
            "investor": {"wouldInvest": "not-yet", "verdict": "Not today.",
                         "concerns": ["No evidence."], "missingEvidence": ["Any interview."],
                         "milestones": [{"title": "Five sessions", "timeframe": "2 weeks", "body": "Run them."}],
                         "recommendation": "Pass for now."},
            "questions": [{"category": "Competition", "question": f"Question {i}",
                           "why": "Because.", "goodAnswer": "Evidence."} for i in range(12)],
            "roadmap": [{"week": "Week 1", "title": "Comparison", "body": "Do it.",
                         "priority": "critical", "impact": "high", "difficulty": "low", "owner": "Ojus"}],
            "checklist": [{"label": "Run the comparison", "group": "This week"}],
        }
    monkeypatch.setattr(analyst, "complete_json", fake_analyst_json)

    async def fake_investor(*a, **k):
        return "Your competition score is 3.8. Why would anyone pay you instead of using ChatGPT?"
    monkeypatch.setattr(investor, "complete", fake_investor)

    async def fake_pitch(prompt, **k):
        if "ask them to pitch" in prompt:
            return "Right. You have ninety seconds. What are you building?"
        return "That is not a number. How many people have actually paid you?"
    monkeypatch.setattr(pitch, "complete", fake_pitch)

    async def fake_debrief_json(prompt, **k):
        return {
            "survived": False, "score": 4.5,
            "verdict": "Honest, but thin on evidence.",
            "handledWell": ["Conceded honestly rather than bluffing."],
            "struggledWith": ["No numbers anywhere."],
            "moments": [
                {"quote": "Honestly I have not tested that yet.", "issue": "Admits the core claim is untested."},
                {"quote": "we grew 400 percent last quarter", "issue": "FABRICATED - must be stripped."},
            ],
            "nextTime": ["Run the comparison before the next meeting."],
        }
    monkeypatch.setattr(pitch, "complete_json", fake_debrief_json)


def test_health_reports_key_status():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"
    assert "anthropic" in r.json()["keys"]


def test_cors_preflight_is_never_rate_limited():
    """Engineering rule 2. An OPTIONS returning 429 takes the whole site down."""
    for _ in range(80):
        r = client.options(
            "/api/interview/turn",
            headers={"Origin": "http://localhost:3000",
                     "Access-Control-Request-Method": "POST",
                     "Access-Control-Request-Headers": "content-type"},
        )
        assert r.status_code != 429


def test_start_returns_first_question_and_full_checklist():
    r = client.post("/api/interview/start", json={"profile": PROFILE, "archetype": "seed_vc"})
    assert r.status_code == 200
    body = r.json()
    assert body["reply"]["role"] == "ai"
    assert body["reply"]["area"] == "problem_evidence"
    assert len(body["checklist"]) == 8


def test_vague_answer_produces_a_follow_up_on_the_same_area():
    start = client.post("/api/interview/start", json={"profile": PROFILE}).json()
    transcript = [{"area": start["reply"]["area"], "question": start["reply"]["text"]}]
    r = client.post("/api/interview/turn", json={
        "profile": PROFILE, "checklist": start["checklist"],
        "transcript": transcript, "answer": "We have a lot of interest from founders.",
    })
    assert r.status_code == 200
    body = r.json()
    assert body["reply"]["verdict"] == "vague"
    assert body["reply"]["isFollowUp"] is True
    assert body["reply"]["area"] == "problem_evidence"


def test_solid_answer_advances_to_a_new_area():
    start = client.post("/api/interview/start", json={"profile": PROFILE}).json()
    transcript = [{"area": start["reply"]["area"], "question": start["reply"]["text"]}]
    r = client.post("/api/interview/turn", json={
        "profile": PROFILE, "checklist": start["checklist"], "transcript": transcript,
        "answer": "I interviewed 15 founders in July and 11 said they had no idea what investors would ask.",
    }).json()
    assert r["reply"]["verdict"] == "answered"
    assert r["reply"]["isFollowUp"] is False
    assert r["reply"]["area"] != "problem_evidence"


def test_turn_rejects_empty_transcript():
    r = client.post("/api/interview/turn", json={
        "profile": PROFILE, "checklist": [], "transcript": [], "answer": "hello",
    })
    assert r.status_code == 422


def test_turn_rejects_oversized_answer():
    start = client.post("/api/interview/start", json={"profile": PROFILE}).json()
    r = client.post("/api/interview/turn", json={
        "profile": PROFILE, "checklist": start["checklist"],
        "transcript": [{"area": "problem_evidence", "question": "Q"}],
        "answer": "x" * 5000,
    })
    assert r.status_code == 413


def test_report_strips_numbers_the_founder_never_said():
    """The anti-fabrication gate, end to end. The stub summary invents 90000 users."""
    transcript = [{"area": "problem_evidence", "question": "Q1",
                   "answer": "I spoke to 15 founders.", "verdict": "answered"}]
    r = client.post("/api/report", json={"profile": PROFILE, "transcript": transcript, "checklist": []})
    assert r.status_code == 200
    report = r.json()
    assert "90000" not in json.dumps(report), "fabricated number reached the report"
    assert len(report["scores"]) == 8
    assert len(report["questions"]) == 12
    assert len(report["market"]) == 6
    assert report["investor"]["wouldInvest"] == "not-yet"
    assert report["swot"]["strengths"] == ["Ships fast"]
    assert report["scores"][0]["confidence"] == "high"
    assert report["risks"][0]["severity"] == "critical"


def test_report_rejects_empty_transcript():
    r = client.post("/api/report", json={"profile": PROFILE, "transcript": []})
    assert r.status_code == 422


@requires_weasyprint
def test_pdf_endpoint_returns_a_real_pdf_from_the_request_body():
    """Rule 1: the PDF is built from the body, never from server-side state."""
    transcript = [{"area": "problem_evidence", "question": "Q1",
                   "answer": "I spoke to 15 founders.", "verdict": "answered"}]
    report = client.post("/api/report", json={"profile": PROFILE, "transcript": transcript}).json()
    r = client.post("/api/report/pdf", json=report)
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/pdf"
    assert r.content[:5] == b"%PDF-"
    assert len(r.content) > 2000


def test_investor_challenges_using_the_report():
    transcript = [{"area": "problem_evidence", "question": "Q1",
                   "answer": "I spoke to 15 founders.", "verdict": "answered"}]
    report = client.post("/api/report", json={"profile": PROFILE, "transcript": transcript}).json()
    r = client.post("/api/investor", json={"profile": PROFILE, "report": report, "history": []})
    assert r.status_code == 200
    assert "ChatGPT" in r.json()["reply"]["text"]


# ---------------- mock pitch session ----------------

def _report():
    transcript = [{"area": "problem_evidence", "question": "Q1",
                   "answer": "I spoke to 15 founders.", "verdict": "answered"}]
    return client.post("/api/report", json={"profile": PROFILE, "transcript": transcript}).json()


def test_pitch_opens_by_asking_them_to_pitch():
    r = client.post("/api/pitch/turn", json={
        "profile": PROFILE, "report": _report(), "history": [], "phase": "opening", "asked": 0,
    })
    assert r.status_code == 200
    body = r.json()
    assert body["done"] is False
    assert body["phase"] == "grilling"
    assert body["reply"]["role"] == "ai"
    assert body["reply"]["text"]


def test_pitch_advances_through_phases_to_done():
    report = _report()
    history = []
    phase, asked = "opening", 0
    for i in range(14):
        r = client.post("/api/pitch/turn", json={
            "profile": PROFILE, "report": report, "history": history,
            "phase": phase, "asked": asked,
        }).json()
        phase, asked = r["phase"], r["asked"]
        history.append(r["reply"])
        if r["done"]:
            break
        history.append({"id": f"f{i}", "role": "founder", "text": "We have 40 users and 3 pilots."})
    assert phase == "done", f"pitch never ended; stuck in {phase}"
    assert asked >= 6


def test_pitch_targets_the_weakest_area():
    report = _report()
    r = client.post("/api/pitch/turn", json={
        "profile": PROFILE, "report": report,
        "history": [{"id": "p0", "role": "ai", "text": "Pitch me."},
                    {"id": "f0", "role": "founder", "text": "We help founders."}],
        "phase": "opening", "asked": 0,
    }).json()
    lowest = sorted(report["scores"], key=lambda s: s["score"])[0]["label"]
    assert r["targetArea"] == lowest


def test_debrief_scores_and_strips_fabricated_quotes():
    report = _report()
    history = [
        {"id": "p0", "role": "ai", "text": "Why not ChatGPT?"},
        {"id": "f0", "role": "founder", "text": "Honestly I have not tested that yet."},
    ]
    r = client.post("/api/pitch/debrief", json={
        "profile": PROFILE, "report": report, "history": history,
    })
    assert r.status_code == 200
    d = r.json()
    assert 0 <= d["score"] <= 10
    assert isinstance(d["survived"], bool)
    # the stub returns a quote the founder never said; it must be dropped
    for m in d["moments"]:
        assert m["quote"].lower() in " ".join(h["text"] for h in history if h["role"] == "founder").lower()


def test_debrief_rejects_empty_meeting():
    r = client.post("/api/pitch/debrief", json={"profile": PROFILE, "report": _report(), "history": []})
    assert r.status_code == 422


# ---------------- quick mode ----------------

def test_quick_start_returns_six_areas():
    r = client.post("/api/interview/start", json={"profile": PROFILE, "depth": "quick"})
    assert r.status_code == 200
    assert len(r.json()["checklist"]) == 6


def test_full_start_still_returns_eight():
    r = client.post("/api/interview/start", json={"profile": PROFILE, "depth": "full"})
    assert len(r.json()["checklist"]) == 8


def test_quick_report_has_the_compact_shape():
    transcript = [{"area": "problem_evidence", "question": "Q1",
                   "answer": "I spoke to 15 founders.", "verdict": "answered"}]
    r = client.post("/api/report/quick", json={"profile": PROFILE, "transcript": transcript})
    assert r.status_code == 200
    q = r.json()
    assert q["kind"] == "quick"
    assert len(q["scores"]) == 5
    assert 0 <= q["overall"] <= 10
    assert q["nextStep"]
    # the compact report must not carry the heavy sections
    assert "sections" not in q and "roadmap" not in q and "questions" not in q


def test_quick_report_strips_fabricated_numbers_too():
    transcript = [{"area": "problem_evidence", "question": "Q1",
                   "answer": "We have not launched.", "verdict": "conceded"}]
    r = client.post("/api/report/quick", json={"profile": PROFILE, "transcript": transcript})
    assert "90000" not in json.dumps(r.json())


def test_quick_report_rejects_empty_transcript():
    r = client.post("/api/report/quick", json={"profile": PROFILE, "transcript": []})
    assert r.status_code == 422
