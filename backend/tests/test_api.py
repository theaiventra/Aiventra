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

from app import (analyst, competitors, evaluator, investor, market, pitch,
                 plan, questioner, screening, signals)
from app.main import app

client = TestClient(app)

PROFILE = {
    "name": "Aiventra",
    "oneLiner": "An AI startup consultant that interviews founders.",
    "industry": "B2B SaaS", "stage": "idea",
    "targetCustomer": "Pre-seed founders", "team": "Solo", "country": "India",
}


@pytest.fixture(autouse=True)
def reset_rate_limiter():
    """The limiter keeps per-IP state in memory, and every test shares one IP.
    Without this the suite trips its own rate limit and later tests fail oddly."""
    from app import main
    main._HITS.clear()
    yield
    main._HITS.clear()


@pytest.fixture(autouse=True)
def stub_models(monkeypatch):
    # The questioner returns a question AND tappable options in one JSON call.
    async def fake_question(*a, **k):
        return {
            "question": "What problem are you solving, and how do you know it is real?",
            "options": ["I have this problem myself", "I have spoken to people who have it"],
        }
    monkeypatch.setattr(questioner, "complete_json", fake_question)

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
                           [k for k, _ in analyst.CATEGORIES]],
                # Seven of each: the report keeps the top five (four critical risks).
                "executive": {"strengths": [f"Strength {i}." for i in range(7)],
                              "weaknesses": [f"Weakness {i}." for i in range(7)],
                              "risks": [f"Critical risk {i}." for i in range(7)],
                              "nextSteps": [f"Action {i}." for i in range(7)]},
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
                # the second advantage invents 70000 — the gate must strip it
                "advantages": ["It refuses a vague answer.", "Already used by 70000 founders."],
                "weaknesses": ["ChatGPT is free and already installed."],
                "businessModel": {"revenue": "Subscription.", "pricing": "Untested.", "margins": "Unmeasured.",
                                  "scalability": "Good.", "recurring": "Weak.",
                                  "risks": ["Episodic need."], "recommendations": ["Try per-report."]},
                "gtm": {"channels": [{"name": "Campus", "body": "Warm.", "tone": "good"}],
                        "acquisition": "Conversations.", "distribution": "A website, shared on campus.",
                        "sales": "Founder-led.",
                        "marketing": "None.", "earlyAdopters": "Student founders.",
                        "marketingRisks": ["Campus reach ends at the campus gate."],
                        "recommendations": ["Five sessions."]},
            }
        if '"risks"' in prompt and '"swot"' in prompt:
            return {
                "risks": [{"title": "Free substitute", "severity": "critical", "category": "market",
                           "description": "ChatGPT does this.", "whyItMatters": "Terminal.",
                           "mitigation": "Run the comparison."},
                          {"title": "Nobody pays", "severity": "high", "category": "Business",
                           "description": "Founders have no budget.", "whyItMatters": "No revenue.",
                           "mitigation": "Test a price."},
                          {"title": "Evaluator too soft", "severity": "medium", "category": "technical",
                           "description": "It accepts thin answers.", "whyItMatters": "Then it is a chatbot.",
                           "mitigation": "Calibrate it."},
                          {"title": "Solo founder", "severity": "medium", "category": "execution",
                           "description": "One person.", "whyItMatters": "Exams interrupt.",
                           "mitigation": "Cut scope."},
                          {"title": "Mislabelled", "severity": "low", "category": "legal",
                           "description": "The model made up a category.", "whyItMatters": "It must still show.",
                           "mitigation": "Fall back."}],
                "swot": {"strengths": ["Ships fast"], "weaknesses": ["No evidence"],
                         "opportunities": ["Accelerators"], "threats": ["Frontier models"]},
            }
        if "toughest questions" in prompt:
            # 24 distinct questions and a repeat of the first: the report keeps 20.
            qs = [{"category": "Competition", "question": f"Question {i}?",
                   "why": "Because.", "goodAnswer": "Evidence."} for i in range(24)]
            qs.insert(1, {"category": "Competition", "question": "question 0 ?",
                          "why": "Same thing again.", "goodAnswer": "Evidence."})
            return {"questions": qs}
        return {
            "investor": {"wouldInvest": "not-yet", "verdict": "Not today.",
                         "concerns": ["No evidence."], "missingEvidence": ["Any interview."],
                         "milestones": [{"title": "Five sessions", "timeframe": "2 weeks", "body": "Run them."}],
                         "recommendation": "Pass for now."},
            "roadmap": [{"week": "Week 1", "title": "Comparison", "body": "Do it.",
                         "priority": "critical", "impact": "high", "difficulty": "low", "owner": "Ojus"}],
            "checklist": [{"label": "Run the comparison", "group": "This week"}],
        }
    monkeypatch.setattr(analyst, "complete_json", fake_analyst_json)

    # The screening checklist has its own model calls, one per group of questions.
    async def fake_screening_json(prompt, **k):
        answers = {
            # true, and quoted exactly
            "N2": {"id": "N2", "answer": "yes", "quote": "I spoke to 15 founders."},
            # a yes with a quote the founder never said — the gate must refuse it
            "T2": {"id": "T2", "answer": "yes", "quote": "Three customers have paid us."},
            # a yes with no quote at all
            "F4": {"id": "F4", "answer": "yes", "quote": ""},
        }
        return {"items": [
            answers.get(i.id, {"id": i.id, "answer": "no", "quote": "",
                               "missing": "Nothing was said about this."})
            for i in screening.CHECKLIST if f"\n{i.id}. " in prompt
        ] + [{"id": "ZZ", "answer": "yes", "quote": "I spoke to 15 founders."}]}
    monkeypatch.setattr(screening, "complete_json", fake_screening_json)

    # The competitor pipeline talks to the web and to its own model call. Stub both,
    # so report tests exercise the report and not the network.
    async def fake_competitor_json(prompt, **k):
        if "web search queries" in prompt:
            return {"queries": ["ai pitch feedback tool"]}
        if "Identify up to" in prompt:
            return {"summary": "Crowded at the free end.", "competitors": [
                {"name": "Yoodli", "type": "direct", "whatItDoes": "AI speech coach",
                 "pricing": "$8/mo", "weaknesses": "Coaches delivery only",
                 "threat": "high", "citations": [1]}]}
        if "underserved" in prompt:
            return {"gaps": [{"gap": "Nothing grades substance", "evidence": "All results coach delivery.",
                              "opportunity": "Grade the business.", "confidence": "observed"}]}
        return {"differentiation": [{"area": "Pricing", "marketDoesToday": "$8-20/mo",
                                     "yourOpportunity": "Charge per report", "howToDoIt": "Tie it to a deadline.",
                                     "difficulty": "low", "impact": "high"}],
                "positioning": "The one that refuses your first answer.",
                "doNotCopy": ["Deck generation"]}
    monkeypatch.setattr(competitors, "complete_json", fake_competitor_json)

    class _R:
        def __init__(self, t, u): self.title, self.url, self.snippet = t, u, "$8/mo. 1.5 million graduates. ToothCo raised $12M in March 2026."

    async def fake_search_many(queries, n=5):
        return [_R("Yoodli pricing", "https://yoodli.ai/pricing")]
    monkeypatch.setattr(competitors, "search_many", fake_search_many)
    monkeypatch.setattr(competitors, "has_search", lambda: True)

    # The market agent also talks to the web and to its own model call.
    async def fake_market_json(prompt, **k):
        if "web search queries" in prompt:
            return {"queries": ["engineering graduates india"]}
        if "Pull out what the results" in prompt:
            return {"summary": "Mostly national figures.", "findings": [
                {"label": "Size of the segment", "claim": "Graduates per year",
                 "figure": "1.5 million", "period": "2026", "citations": [1]}]}
        return {"verdict": "not_comparable", "gap": "Different scope.",
                "whatToCount": "Count your own campus."}
    monkeypatch.setattr(market, "complete_json", fake_market_json)
    monkeypatch.setattr(market, "search_many", fake_search_many)
    monkeypatch.setattr(market, "has_search", lambda: True)

    async def fake_signals_json(prompt, **k):
        if "web search queries" in prompt:
            return {"queries": ["dental ai funding"]}
        return {"summary": "Two funded players.", "heat": "active", "signals": [
            {"kind": "funding", "headline": "A similar company raised",
             "who": "ToothCo", "amount": "$12M", "date": "March 2026",
             "soWhat": "Someone is funded to do nearly this.", "citations": [1]}],
            "whatThisMeans": "Validation and a warning.", "nothingFoundOn": []}
    monkeypatch.setattr(signals, "complete_json", fake_signals_json)
    monkeypatch.setattr(signals, "search_many", fake_search_many)
    monkeypatch.setattr(signals, "has_search", lambda: True)

    async def fake_plan_json(prompt, **k):
        if "path forward" in prompt:
            return {"pivots": [{"pivot": "Sell to placement cells",
                                "trigger": "If ten students will not pay",
                                "keeps": "The matching", "changes": "The buyer",
                                "difficulty": "medium"}],
                    "pivotNote": "Too early to pivot.",
                    "milestones": [{"milestone": "Twenty students have used it",
                                    "whyInvestorsCare": "Real demand",
                                    "doneWhen": "Problem reaches band 5-6"}],
                    "readyToRaise": "not_yet",
                    "raiseNote": "Not ready. Nothing tested outside your circle.",
                    "applyTo": [{"kind": "incubator", "whatKind": "A campus incubator",
                                 "whatTheyLookFor": "A demo and some users",
                                 "whenReady": "After twenty students"}]}
        return {"oneThing": "Message ten final-year students this week.",
                "thisWeek": [{"action": "Message ten students outside your course",
                              "why": "Problem is band 3-4", "timeEstimate": "2 hours",
                              "doneWhen": "Ten replies"}],
                "validate": [{"question": "What did you do last time you looked?",
                              "whyAsk": "Tests the problem",
                              "whatWouldChangeYourMind": "They found one easily"},
                             {"question": "Would you pay for this?",
                              "whyAsk": "x", "whatWouldChangeYourMind": "y"}],
                "biggestRisk": {"risk": "No payer", "whyFatal": "No revenue at any volume.",
                                "killCondition": "Ten students refuse to pay",
                                "cheapestTest": "Ask the next ten"}}
    monkeypatch.setattr(plan, "complete_json", fake_plan_json)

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
    assert len(body["checklist"]) == 18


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
    # A follow-up carries tappable options like any other question, not just
    # the two escape hatches, and tells the client whether they combine.
    assert len(body["reply"]["options"]) > 2
    assert "multiSelect" in body["reply"]
    assert isinstance(body["reply"]["multiSelect"], bool)


def _two_vague_answers(tapped_second: bool):
    """Vague typed answer, then a vague answer to the follow-up."""
    start = client.post("/api/interview/start", json={"profile": PROFILE}).json()
    t = [{"area": start["reply"]["area"], "question": start["reply"]["text"]}]
    first = client.post("/api/interview/turn", json={
        "profile": PROFILE, "checklist": start["checklist"], "transcript": t,
        "answer": "We have a lot of interest from founders.",
    }).json()
    assert first["reply"]["isFollowUp"] is True
    t = [{**t[0], "answer": "We have a lot of interest from founders.", "verdict": "vague"},
         {"area": first["reply"]["area"], "question": first["reply"]["text"]}]
    return client.post("/api/interview/turn", json={
        "profile": PROFILE, "checklist": first["checklist"], "transcript": t,
        "answer": "I have spoken to a lot of people informally", "tapped": tapped_second,
    }).json()


def test_a_tapped_answer_to_a_follow_up_moves_on_instead_of_asking_a_third_time():
    """The loop: tap, 'more detail please', tap, 'more detail please'. Options are
    category-level, so a tapped answer can never carry what the follow-up wants."""
    r = _two_vague_answers(tapped_second=True)
    assert r["reply"]["area"] != "problem_evidence"
    assert r["reply"]["isFollowUp"] is False


def test_a_typed_vague_answer_keeps_the_normal_follow_up_budget():
    r = _two_vague_answers(tapped_second=False)
    assert r["reply"]["area"] == "problem_evidence"
    assert r["reply"]["isFollowUp"] is True


def test_health_shows_which_models_are_configured_but_never_keys():
    body = client.get("/health").json()
    assert set(body["chains"]) == {"main", "evaluator"}
    flat = " ".join(body["chains"]["main"] + body["chains"]["evaluator"])
    assert "key" not in flat.lower()


def test_a_dead_main_chain_falls_back_to_the_evaluators_models(monkeypatch):
    """Production ran for weeks with MODEL_CHAIN pointing at a model that failed
    every call: every question and report was fallback text, while the evaluator
    on its own chain worked. One dead setting must not do that again."""
    import asyncio
    from app import model_client
    from app.config import get_settings
    s = get_settings()
    monkeypatch.setattr(s, "gemini_key", "test")
    monkeypatch.setattr(s, "model_chain", ["gemini:retired-model"])
    monkeypatch.setattr(s, "evaluator_chain", ["gemini:working-model"])
    tried = []

    async def fake_gemini(model, system, prompt, max_tokens, temperature):
        tried.append(model)
        if model == "retired-model":
            raise model_client._Retryable("gemini retired-model -> 404")
        return '{"ok": true}'
    monkeypatch.setattr(model_client, "_gemini", fake_gemini)

    out = asyncio.run(model_client.complete_json("hi"))
    assert out == {"ok": True}
    assert tried == ["retired-model", "working-model"]


def test_output_cut_off_by_the_token_limit_is_treated_as_a_failure():
    """Thinking models spend output budget on reasoning. A MAX_TOKENS stop with
    half a JSON object was passed on as if it were an answer, so the backup model
    was never tried and every question and report fell back to written text."""
    from app.model_client import _Retryable, _gemini_text
    cut = {"candidates": [{"finishReason": "MAX_TOKENS",
                           "content": {"parts": [{"text": '{"question": "Which of'}]}}]}
    with pytest.raises(_Retryable):
        _gemini_text(cut, "gemini-flash-latest")
    ok = {"candidates": [{"finishReason": "STOP",
                          "content": {"parts": [{"text": '{"ok": true}'}]}}]}
    assert _gemini_text(ok, "m") == '{"ok": true}'


def test_gemini_gets_room_to_think_beyond_the_answer_budget(monkeypatch):
    import asyncio
    from app import model_client
    from app.config import get_settings
    monkeypatch.setattr(get_settings(), "gemini_key", "test")
    sent = {}

    class FakeResponse:
        status_code = 200
        def raise_for_status(self): pass
        def json(self):
            return {"candidates": [{"finishReason": "STOP", "content": {"parts": [{"text": "hi"}]}}]}

    class FakeClient:
        def __init__(self, *a, **k): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def post(self, url, **kw):
            sent.update(kw["json"]["generationConfig"])
            return FakeResponse()

    monkeypatch.setattr(model_client.httpx, "AsyncClient", FakeClient)
    asyncio.run(model_client._gemini("m", "", "p", 400, 0.3))
    assert sent["maxOutputTokens"] == 400 + model_client.THINKING_HEADROOM


def test_unreadable_json_from_the_main_chain_is_retried_on_the_backup(monkeypatch):
    """No exception, just unparseable text twice: the backup must still be asked."""
    import asyncio
    from app import model_client
    from app.config import get_settings
    s = get_settings()
    monkeypatch.setattr(s, "gemini_key", "test")
    monkeypatch.setattr(s, "model_chain", ["gemini:thinker"])
    monkeypatch.setattr(s, "evaluator_chain", ["gemini:lite"])
    calls = []

    async def fake_gemini(model, system, prompt, max_tokens, temperature):
        calls.append(model)
        return "not json at all" if model == "thinker" else '{"question": "ok?"}'
    monkeypatch.setattr(model_client, "_gemini", fake_gemini)

    out = asyncio.run(model_client.complete_json("hi"))
    assert out == {"question": "ok?"}
    assert calls == ["thinker", "thinker", "lite"], "first try, repair, then the backup"


def test_health_reports_the_running_commit_and_recent_model_failures(monkeypatch):
    monkeypatch.setenv("RENDER_GIT_COMMIT", "0b42336dede8cfcbee3fc6419e72cc7c3fb5801c")
    body = client.get("/health").json()
    assert body["commit"] == "0b42336"
    assert isinstance(body["recentModelFailures"], list)


def test_a_failed_model_call_is_recorded_without_keys_or_founder_text(monkeypatch):
    """/health is public. It may say WHY a model failed; it must never show a key
    or anything a founder said."""
    import asyncio
    from app import model_client
    from app.config import get_settings
    s = get_settings()
    monkeypatch.setattr(s, "gemini_key", "AIzaSySECRETSECRETSECRET")
    monkeypatch.setattr(s, "model_chain", ["gemini:dead"])
    monkeypatch.setattr(s, "evaluator_chain", ["gemini:alive"])
    model_client.RECENT_FAILURES.clear()
    founder_secret = "Our secret customer is Acme Hospital"

    async def fake_gemini(model, system, prompt, max_tokens, temperature):
        if model == "dead":
            body = ('{"error": {"code": 429, "status": "RESOURCE_EXHAUSTED", '
                    '"message": "Quota exceeded. key=AIzaSySECRETSECRETSECRET"}}')
            raise model_client._Retryable("gemini dead -> 429", model_client._http_why(429, body))
        return '{"summary": "' + founder_secret + '"'   # cut off: not valid JSON
    monkeypatch.setattr(model_client, "_gemini", fake_gemini)

    asyncio.run(model_client.complete_json("tell me about " + founder_secret))
    recorded = " ".join(f["why"] for f in model_client.RECENT_FAILURES)
    assert "429 RESOURCE_EXHAUSTED" in recorded and "Quota exceeded" in recorded
    assert "unreadable JSON" in recorded
    assert "AIzaSySECRET" not in recorded and "SECRETSECRET" not in recorded
    assert "Acme" not in recorded
    health = client.get("/health").json()
    assert "Acme" not in str(health) and "SECRETSECRET" not in str(health)


def _fake_http(monkeypatch, responses, seen):
    """Patch httpx so _gemini sees a scripted sequence of (status, body)."""
    from app import model_client

    class FakeResponse:
        def __init__(self, status, body):
            self.status_code, self._body = status, body
        @property
        def text(self): return json.dumps(self._body)
        def json(self): return self._body
        def raise_for_status(self): pass

    class FakeClient:
        def __init__(self, *a, **k): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def post(self, url, **kw):
            seen.append({"url": url, "params": kw.get("params"), "headers": kw.get("headers", {})})
            return FakeResponse(*responses.pop(0))

    monkeypatch.setattr(model_client.httpx, "AsyncClient", FakeClient)

    async def no_wait(*_): pass
    monkeypatch.setattr(model_client.asyncio, "sleep", no_wait)


OK_BODY = {"candidates": [{"finishReason": "STOP", "content": {"parts": [{"text": "fine"}]}}]}


def test_the_gemini_key_is_sent_in_a_header_and_never_in_the_url(monkeypatch):
    """httpx logged every request URL, and the key was in it: it showed up in plain
    text in the Render logs on every single call."""
    import asyncio
    from app import model_client
    from app.config import get_settings
    monkeypatch.setattr(get_settings(), "gemini_key", "AQ.secret-key-value-0123456789")
    seen = []
    _fake_http(monkeypatch, [(200, OK_BODY)], seen)
    asyncio.run(model_client._gemini("m", "", "p", 100, 0.3))
    assert "secret-key-value" not in seen[0]["url"]
    assert not seen[0]["params"]
    assert seen[0]["headers"]["x-goog-api-key"] == "AQ.secret-key-value-0123456789"


def test_a_busy_model_is_retried_before_falling_through(monkeypatch):
    import asyncio
    from app import model_client
    from app.config import get_settings
    s = get_settings()
    monkeypatch.setattr(s, "gemini_key", "k")
    monkeypatch.setattr(s, "model_chain", ["gemini:m"])
    monkeypatch.setattr(s, "evaluator_chain", [])
    busy = {"error": {"code": 503, "status": "UNAVAILABLE", "message": "overloaded"}}
    seen = []
    _fake_http(monkeypatch, [(503, busy), (503, busy), (200, OK_BODY)], seen)
    assert asyncio.run(model_client.complete("p")) == "fine"
    assert len(seen) == 3


def test_an_exhausted_quota_is_not_retried(monkeypatch):
    """429 'exceeded your current quota' does not clear by waiting: move on at once."""
    import asyncio
    from app import model_client
    from app.config import get_settings
    s = get_settings()
    monkeypatch.setattr(s, "gemini_key", "k")
    monkeypatch.setattr(s, "model_chain", ["gemini:main"])
    monkeypatch.setattr(s, "evaluator_chain", ["gemini:backup"])
    quota = {"error": {"code": 429, "status": "RESOURCE_EXHAUSTED",
                       "message": "You exceeded your current quota"}}
    seen = []
    _fake_http(monkeypatch, [(429, quota), (200, OK_BODY)], seen)
    assert asyncio.run(model_client.complete("p")) == "fine"
    assert [x["url"].split("/models/")[1].split(":")[0] for x in seen] == ["main", "backup"]


def test_no_more_than_the_cap_of_model_calls_run_at_once(monkeypatch):
    """A report fans out to ~15 calls at once; the burst is what drew the 503s."""
    import asyncio
    from app import model_client
    from app.config import get_settings
    s = get_settings()
    monkeypatch.setattr(s, "gemini_key", "k")
    monkeypatch.setattr(s, "model_chain", ["gemini:m"])
    in_flight, peak = 0, 0

    async def slow(model, system, prompt, max_tokens, temperature):
        nonlocal in_flight, peak
        in_flight += 1
        peak = max(peak, in_flight)
        await asyncio.sleep(0.01)
        in_flight -= 1
        return "ok"
    monkeypatch.setattr(model_client, "_gemini", slow)

    async def burst():
        return await asyncio.gather(*(model_client.complete(f"p{i}") for i in range(15)))
    assert asyncio.run(burst()) == ["ok"] * 15
    assert peak == model_client.MAX_CONCURRENT


def test_new_style_keys_are_masked_in_failure_reasons():
    from app import model_client
    model_client.RECENT_FAILURES.clear()
    model_client._note("gemini:m", "bad key AQ.Ab8RN6JKSH49WSwwyAAzEJ-vfZnEZVik in message")
    assert "Ab8RN6" not in model_client.RECENT_FAILURES[-1]["why"]


# ---------- Claude ----------

def test_claude_requests_never_send_temperature():
    """Sonnet 5.5 rejects temperature with a 400; sending it would fail every call."""
    from app.model_client import _anthropic_body
    for model in ("claude-sonnet-5-5", "claude-haiku-5-5", "claude-sonnet-4-5"):
        assert "temperature" not in _anthropic_body(model, "s", "p", 400)


def test_claude_5_models_get_low_effort_and_room_to_think():
    from app.model_client import THINKING_HEADROOM, _anthropic_body
    body = _anthropic_body("claude-sonnet-5-5", "s", "p", 400)
    assert body["output_config"] == {"effort": "low"}
    assert body["max_tokens"] == 400 + THINKING_HEADROOM
    old = _anthropic_body("claude-sonnet-4-5", "s", "p", 400)
    assert "output_config" not in old and old["max_tokens"] == 400


def test_a_claude_answer_cut_off_at_max_tokens_is_a_failure():
    from app.model_client import _Retryable, _anthropic_text
    with pytest.raises(_Retryable):
        _anthropic_text({"stop_reason": "max_tokens",
                         "content": [{"type": "text", "text": '{"question": "Wh'}]}, "m")
    ok = {"stop_reason": "end_turn", "content": [{"type": "thinking", "thinking": "..."},
                                                 {"type": "text", "text": "fine"}]}
    assert _anthropic_text(ok, "m") == "fine"


def test_a_claude_rate_limit_is_retried_but_a_spend_cap_is_not():
    from app.model_client import _anthropic_failure
    rate = '{"type":"error","error":{"type":"rate_limit_error","message":"slow down"}}'
    cap = ('{"type":"error","error":{"type":"rate_limit_error","message":"cap",'
           '"details":{"error_code":"enforced_spend_limit_reached"}}}')
    assert _anthropic_failure("m", 429, rate).transient is True
    assert _anthropic_failure("m", 429, cap).transient is False
    assert _anthropic_failure("m", 529, "{}").transient is True
    assert _anthropic_failure("m", 400, "{}").transient is False


def test_default_chains_use_current_claude_models():
    """Read from the source, not by reloading the module: a reload hands other
    modules a different settings object and breaks tests that run after it."""
    import inspect
    from app import config
    src = inspect.getsource(config)
    assert '"anthropic:claude-sonnet-5-5,anthropic:claude-haiku-5-5,gemini:gemini-flash-latest"' in src
    assert '"anthropic:claude-haiku-5-5,gemini:gemini-flash-lite-latest"' in src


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
    assert len(report["scores"]) == 13
    assert len(report["questions"]) == 20
    assert len(report["market"]) == 6
    assert report["investor"]["wouldInvest"] == "not-yet"
    assert report["swot"]["strengths"] == ["Ships fast"]
    assert report["scores"][0]["confidence"] == "high"
    assert report["risks"][0]["severity"] == "critical"


def _full_report() -> dict:
    transcript = [{"area": "problem_evidence", "question": "Q1",
                   "answer": "I spoke to 15 founders.", "verdict": "answered"}]
    r = client.post("/api/report", json={"profile": PROFILE, "transcript": transcript, "checklist": []})
    assert r.status_code == 200
    return r.json()


def test_the_summary_has_top_five_strengths_weaknesses_and_actions():
    ex = _full_report()["executive"]
    assert ex["strengths"] == [f"Strength {i}." for i in range(5)]
    assert ex["weaknesses"] == [f"Weakness {i}." for i in range(5)]
    assert len(ex["risks"]) == 4
    # Order is the priority, so it must survive untouched.
    assert ex["nextSteps"] == [f"Action {i}." for i in range(5)]


def test_the_report_asks_for_twenty_questions_and_drops_repeats():
    qs = [q["question"] for q in _full_report()["questions"]]
    assert len(qs) == 20
    assert len({q.lower() for q in qs}) == 20
    assert "question 0 ?" not in qs, "the same question worded twice took a slot"


def test_the_questions_have_their_own_model_call():
    """They used to share a call with the verdict, roadmap and checklist, where a
    long list could be cut off and take the other three sections with it."""
    import inspect
    assert "questions" not in inspect.getsource(analyst._investor)
    assert "exactly {QUESTION_COUNT}" in inspect.getsource(analyst._questions)
    assert analyst.QUESTION_COUNT == 20


def test_every_risk_lands_in_one_of_the_four_categories():
    risks = _full_report()["risks"]
    by_title = {r["title"]: r["category"] for r in risks}
    assert by_title["Free substitute"] == "market"
    assert by_title["Nobody pays"] == "business", "category match should ignore case"
    assert by_title["Evaluator too soft"] == "technical"
    assert by_title["Solo founder"] == "execution"
    # A category the model invented must not lose the risk.
    assert by_title["Mislabelled"] == "business"


def test_go_to_market_covers_distribution_and_marketing_risks():
    gtm = _full_report()["gtm"]
    assert gtm["distribution"] == "A website, shared on campus."
    assert gtm["marketingRisks"] == ["Campus reach ends at the campus gate."]


def test_competitive_advantages_pass_through_the_fabrication_gate():
    pos = _full_report()["competitivePosition"]
    assert pos["advantages"][0] == "It refuses a vague answer."
    assert "70000" not in json.dumps(pos), "an invented user count reached the report"
    assert pos["weaknesses"] == ["ChatGPT is free and already installed."]


def test_the_pdf_content_covers_every_section_of_the_report():
    """Checked on the HTML, so it runs where WeasyPrint cannot load."""
    from app import pdf
    from app.models import Report
    html = pdf.build_html(Report.model_validate(_full_report()))
    for heading in ["Executive summary", "Top strengths", "Top weaknesses", "Critical risks",
                    "Recommended actions", "Priority 1", "Priority 5", "Readiness scores",
                    "Problem validation", "Pain level", "Frequency", "Existing alternatives",
                    "Market", "Competition", "Your competitive advantages",
                    "Where the competition is stronger", "Business model", "Revenue model",
                    "Scalability", "Pricing", "Go-to-market", "Customer acquisition",
                    "Distribution", "Marketing risks", "Business risks", "Technical risks",
                    "Market risks", "Execution risks", "Investor perspective",
                    "Suggested investor questions (20)"]:
        assert heading in html, f"the PDF is missing: {heading}"
    assert "Priority 6" not in html


def test_a_report_saved_before_these_fields_existed_still_loads():
    """Old reports live in browsers and in the database. They have no weaknesses,
    no risk categories and no competitive position, and must still open and export."""
    from app import pdf
    from app.models import Report
    old = _full_report()
    del old["competitivePosition"]
    del old["executive"]["weaknesses"]
    del old["gtm"]["distribution"], old["gtm"]["marketingRisks"]
    for r in old["risks"]:
        del r["category"]
    report = Report.model_validate(old)
    assert report.executive.weaknesses == []
    assert all(r.category == "business" for r in report.risks)
    html = pdf.build_html(report)
    assert "Top weaknesses" not in html, "an empty section should not print a heading"
    assert "Your competitive advantages" not in html
    assert "Business risks" in html


# ---------- the screening checklist, end to end ----------

def test_the_report_carries_the_screening_checklist():
    sc = _full_report()["screening"]
    assert sc["available"] is True
    assert sc["version"] == screening.VERSION
    assert len(sc["items"]) == len(screening.CHECKLIST)
    assert "ZZ" not in {i["id"] for i in sc["items"]}, "a question the model invented was kept"


def test_a_yes_is_only_a_yes_with_the_founders_exact_words():
    by_id = {i["id"]: i for i in _full_report()["screening"]["items"]}
    assert by_id["N2"]["answer"] == "yes"
    assert by_id["N2"]["proof"] == "I spoke to 15 founders."
    assert by_id["N2"]["points"] == 3
    # The model said yes to T2 and quoted words that are not in the transcript.
    # Traction was never asked about in this interview, so it is left out of the
    # score rather than counted for or against.
    assert by_id["T2"]["answer"] == "not_asked"
    assert by_id["T2"]["points"] == 0 and by_id["T2"]["proof"] == ""
    assert "Three customers" not in json.dumps(_full_report()["screening"])


def test_the_screening_score_is_added_up_by_python():
    sc = _full_report()["screening"]
    counted = [i for i in sc["items"] if i["answer"] in ("yes", "no")]
    assert sc["earned"] == sum(i["points"] for i in counted) == 3
    assert sc["possible"] == sum(i["weight"] for i in counted)
    assert sc["score"] == round(sc["earned"] / sc["possible"] * 10, 1)
    assert sc["yes"] + sc["no"] + sc["notAsked"] + sc["notChecked"] == len(sc["items"])


def test_a_failed_screening_call_never_costs_the_report(monkeypatch):
    async def broken(prompt, **k):
        raise RuntimeError("provider down")
    monkeypatch.setattr(screening, "complete_json", broken)
    report = _full_report()
    assert len(report["scores"]) == 13, "the rest of the report must survive"
    assert report["screening"]["available"] is False
    assert report["screening"]["score"] == 0


def test_the_pdf_prints_the_screening_checklist_with_its_proof():
    from app import pdf
    from app.models import Report
    html = pdf.build_html(Report.model_validate(_full_report()))
    assert "Screening checklist" in html
    assert "I spoke to 15 founders." in html
    assert "It does not predict success" in html


def test_a_report_saved_before_the_screening_checklist_still_loads():
    from app import pdf
    from app.models import Report
    old = _full_report()
    del old["screening"]
    report = Report.model_validate(old)
    assert report.screening.available is False
    assert "Screening checklist" not in pdf.build_html(report)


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


def test_full_start_returns_every_area():
    """Every section the report writes must have an area feeding it. The report
    was writing a go-to-market section and Product and Team scores from areas the
    interview never asked about, which is why real reports read thin."""
    r = client.post("/api/interview/start", json={"profile": PROFILE, "depth": "full"})
    assert len(r.json()["checklist"]) == 18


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


# ---------------- question quality ----------------

def test_every_question_carries_a_hint():
    r = client.post("/api/interview/start", json={"profile": PROFILE}).json()
    assert r["reply"]["hint"], "questions should ship with guidance on what answer helps"


def test_no_question_uses_demanding_language():
    """The wording should guide, not demand. Regression guard on tone."""
    from app.questioner import FALLBACK
    banned = ["give me", "prove", "why would anyone", "you must", "justify"]
    for area, q in FALLBACK.items():
        low = q.lower()
        for phrase in banned:
            assert phrase not in low, f"{area.value} question uses '{phrase}': {q}"


def test_every_fallback_question_says_what_answer_is_expected():
    """Each question must be answerable without asking us what we meant.

    A trailing guidance sentence after the question mark is intentional — it tells
    the user what kind of answer helps — so we check for a '?' anywhere, not at the end.
    """
    from app.questioner import FALLBACK
    for area, q in FALLBACK.items():
        assert "?" in q, f"{area.value} is not phrased as a question: {q}"
        assert len(q.split()) >= 8, f"{area.value} is too terse to be unambiguous: {q}"


def test_unclear_answer_triggers_a_rephrase_not_a_challenge(monkeypatch):
    from app import evaluator as ev

    async def unclear_eval(prompt, **k):
        return {"verdict": "unclear", "missing": "question may have been misread",
                "quote": "", "followup": "Let me put that another way."}
    monkeypatch.setattr(ev, "complete_json", unclear_eval)

    start = client.post("/api/interview/start", json={"profile": PROFILE}).json()
    r = client.post("/api/interview/turn", json={
        "profile": PROFILE, "checklist": start["checklist"],
        "transcript": [{"area": start["reply"]["area"], "question": start["reply"]["text"]}],
        "answer": "Sorry, do you mean my customers or my users?",
    }).json()
    assert r["reply"]["verdict"] == "unclear"
    assert r["reply"]["isFollowUp"] is True
    assert r["reply"]["area"] == start["reply"]["area"]


def test_evaluator_failure_defaults_to_unclear_not_an_accusation(monkeypatch):
    """If we cannot read the answer, that is our problem. Never label it dodged."""
    from app import evaluator as ev

    async def broken(prompt, **k):
        raise RuntimeError("model down")
    monkeypatch.setattr(ev, "complete_json", broken)

    start = client.post("/api/interview/start", json={"profile": PROFILE}).json()
    r = client.post("/api/interview/turn", json={
        "profile": PROFILE, "checklist": start["checklist"],
        "transcript": [{"area": start["reply"]["area"], "question": start["reply"]["text"]}],
        "answer": "We have forty users.",
    }).json()
    assert r["reply"]["verdict"] == "unclear"
    assert "sorry" in r["reply"]["text"].lower() or r["reply"]["text"]


# ---------------- long-term vision question ----------------

def test_vision_question_is_worded_exactly_as_specified():
    from app.questioner import FALLBACK
    from app.models import ProbeArea, AREA_HINTS
    q = FALLBACK[ProbeArea.LONG_TERM_VISION]
    assert q == (
        "Looking ahead 5–10 years, what change would you like your company "
        "to create in the industry you're building for?"
    )
    hint = AREA_HINTS[ProbeArea.LONG_TERM_VISION]
    assert "beyond what your product does today" in hint
    assert "not thought that far ahead" in hint


def test_vision_is_asked_after_the_product_is_explained():
    """It needs context, so it must never be the opening question."""
    from app.models import ARCHETYPES, ProbeArea
    for name, cfg in ARCHETYPES.items():
        pos = cfg["priority"].index(ProbeArea.LONG_TERM_VISION)
        assert pos >= 4, f"{name} asks about vision too early (position {pos + 1})"


def test_an_uncertain_vision_answer_is_never_marked_vague_or_dodged(monkeypatch):
    """A question about the future cannot be answered wrongly."""
    import asyncio
    from app import evaluator as ev
    from app.models import ProbeArea, Verdict

    async def harsh(prompt, **k):
        return {"verdict": "vague", "missing": "no specifics",
                "quote": "", "followup": "Be more specific."}
    monkeypatch.setattr(ev, "complete_json", harsh)

    out = asyncio.run(
        ev.evaluate("Looking ahead 5-10 years...",
                    "I suppose I'd like hiring to feel less unfair, broadly speaking.",
                    ProbeArea.LONG_TERM_VISION)
    )
    assert out.verdict is Verdict.ANSWERED, "speculative answers must not be penalised"


def test_the_same_harsh_verdict_still_applies_to_factual_questions(monkeypatch):
    """The override must be scoped to speculative areas only."""
    import asyncio
    from app import evaluator as ev
    from app.models import ProbeArea, Verdict

    async def harsh(prompt, **k):
        return {"verdict": "vague", "missing": "no numbers",
                "quote": "", "followup": "What are the numbers?"}
    monkeypatch.setattr(ev, "complete_json", harsh)

    out = asyncio.run(
        ev.evaluate("What traction do you have?", "Quite a lot of interest.", ProbeArea.TRACTION)
    )
    assert out.verdict is Verdict.PARTIAL


def test_not_having_thought_about_vision_is_a_valid_answer(monkeypatch):
    import asyncio
    from app import evaluator as ev
    from app.models import ProbeArea, Verdict

    async def honest(prompt, **k):
        assert "asks about the future" in prompt, "speculative guidance must reach the model"
        return {"verdict": "conceded", "missing": "", "quote": "", "followup": ""}
    monkeypatch.setattr(ev, "complete_json", honest)

    out = asyncio.run(
        ev.evaluate("Looking ahead...", "Honestly I haven't thought that far ahead yet.",
                    ProbeArea.LONG_TERM_VISION)
    )
    assert out.verdict is Verdict.NOT_RESEARCHED


def test_vision_answer_reaches_the_report(monkeypatch):
    """The answer must flow through to the assessment, not be collected and dropped."""
    seen = {}

    from app import analyst

    async def capture(prompt, **k):
        seen["prompt"] = seen.get("prompt", "") + prompt
        return {}
    monkeypatch.setattr(analyst, "complete_json", capture)

    transcript = [{
        "area": "long_term_vision",
        "question": "Looking ahead 5-10 years, what change would you like to create?",
        "answer": "I want hiring to stop depending on who you already know.",
        "verdict": "answered",
    }]
    client.post("/api/report", json={"profile": PROFILE, "transcript": transcript})
    assert "stop depending on who you already know" in seen["prompt"]


# ---------------- beginner-friendliness ----------------

def test_glossary_endpoint_returns_plain_definitions():
    r = client.get("/api/glossary")
    assert r.status_code == 200
    terms = r.json()["terms"]
    assert len(terms) > 15
    by_name = {t["term"]: t for t in terms}
    assert "traction" in by_name
    assert "using" in by_name["traction"]["meaning"].lower()
    assert by_name["traction"]["example"]


def test_definitions_never_explain_jargon_with_more_jargon():
    """A definition that leans on another unexplained term is not a definition.

    Word boundaries matter here: 'SAM' appears inside 'same', which is not jargon.
    """
    import re
    from app.glossary import GLOSSARY
    unexplained = ["product-market fit", "TAM", "SAM", "SOM", "CAC", "LTV",
                   "ARR", "MRR", "burn rate", "runway", "moat"]
    for term, (meaning, _example) in GLOSSARY.items():
        for j in unexplained:
            if j.lower() == term.lower():
                continue
            pattern = r"\b" + re.escape(j.lower()) + r"\b"
            assert not re.search(pattern, meaning.lower()), f"'{term}' explained using '{j}'"


def test_definitions_are_short_enough_to_read():
    from app.glossary import GLOSSARY
    for term, (meaning, _e) in GLOSSARY.items():
        assert len(meaning.split()) <= 32, f"'{term}' definition is too long to be useful"


def test_jargon_questions_carry_their_definitions():
    """A question containing an unfamiliar word must explain it in place."""
    from app.glossary import terms_for
    from app.models import ProbeArea
    for area in (ProbeArea.TRACTION, ProbeArea.MOAT, ProbeArea.BUSINESS_MODEL,
                 ProbeArea.FREE_SUBSTITUTE, ProbeArea.CUSTOMER_SPECIFICITY):
        assert terms_for(area), f"{area.value} uses business vocabulary with no definition attached"


def test_the_progress_rail_shows_no_jargon():
    """These labels sit on screen for the whole interview, so they must be plain."""
    from app.models import AREA_LABELS
    jargon = ["moat", "traction", "gtm", "mvp", "tam", "cac", "ltv", "churn", "substitute"]
    for area, label in AREA_LABELS.items():
        for j in jargon:
            assert j not in label.lower(), f"progress rail shows jargon: '{label}'"


def test_questions_reach_the_user_with_help_attached():
    r = client.post("/api/interview/start", json={"profile": PROFILE}).json()["reply"]
    assert r["hint"], "every question needs guidance on what answer helps"
    assert "terms" in r, "definitions must travel with the question"


# ---------------- the report is never a dead end ----------------

def test_no_dead_end_phrases_anywhere_in_a_generated_report(monkeypatch):
    """Even when the model returns nothing at all, every field must be useful."""
    from app import analyst

    async def empty(prompt, **k):
        return {}
    monkeypatch.setattr(analyst, "complete_json", empty)

    transcript = [{"area": "problem_evidence", "question": "q",
                   "answer": "An app for college students.", "verdict": "answered"}]
    body = json.dumps(client.post("/api/report/quick",
                                  json={"profile": PROFILE, "transcript": transcript}).json()).lower()
    for phrase in ["not enough", "insufficient", "unable to assess", "no information",
                   "information unavailable", "could not be generated"]:
        assert phrase not in body, f"report contains a dead end: '{phrase}'"


def test_empty_model_output_does_not_fabricate_quick_scores(monkeypatch):
    from app import analyst

    async def empty(prompt, **k):
        return {}
    monkeypatch.setattr(analyst, "complete_json", empty)

    transcript = [{"area": "problem_evidence", "question": "q",
                   "answer": "An app for college students.", "verdict": "answered"}]
    response = client.post("/api/report/quick", json={"profile": PROFILE, "transcript": transcript})
    assert response.status_code == 503
    assert "scores" not in response.json()
    assert "retry" in response.json()["detail"]


def test_empty_model_output_does_not_fabricate_full_scores(monkeypatch):
    from app import analyst

    async def empty(prompt, **k):
        return {}
    monkeypatch.setattr(analyst, "complete_json", empty)

    transcript = [{"area": "traction", "question": "q", "answer": "Not launched yet.",
                   "verdict": "conceded"}]
    response = client.post("/api/report", json={"profile": PROFILE, "transcript": transcript})
    assert response.status_code == 503
    assert "overall" not in response.json()


def test_the_analyst_is_told_never_to_write_a_dead_end():
    from app.analyst import SYSTEM, QUICK_SYSTEM
    for prompt in (SYSTEM, QUICK_SYSTEM):
        assert "not enough information" in prompt.lower()
        assert "never" in prompt.lower()


def test_gap_fill_questions_are_flagged_for_the_ui(monkeypatch):
    """The UI needs to know why it is asking again, so it can explain."""
    from app import evaluator as ev

    async def unusable(prompt, **k):
        return {"verdict": "unclear", "missing": "not sure what was meant",
                "quote": "", "followup": "Let me try again."}
    monkeypatch.setattr(ev, "complete_json", unusable)

    start = client.post("/api/interview/start",
                        json={"profile": PROFILE, "depth": "quick"}).json()
    checklist, transcript = start["checklist"], [
        {"area": start["reply"]["area"], "question": start["reply"]["text"]}]
    seen_gap_fill = False
    for i in range(14):
        r = client.post("/api/interview/turn", json={
            "profile": PROFILE, "depth": "quick", "checklist": checklist,
            "transcript": transcript, "answer": "hmm",
        }).json()
        checklist = r["checklist"]
        if r["reply"].get("isGapFill"):
            seen_gap_fill = True
        if r["done"]:
            break
        transcript = transcript[:-1] + [{**transcript[-1], "answer": "hmm", "verdict": "unclear"}]
        transcript.append({"area": r["reply"]["area"], "question": r["reply"]["text"]})
    assert seen_gap_fill, "a gap-filling question should be marked so the UI can explain it"


TRANSCRIPT = [{"area": "problem_evidence", "question": "Q1",
               "answer": "I spoke to 15 founders.", "verdict": "answered"}]
BODY = {"profile": PROFILE, "transcript": TRANSCRIPT}


def test_the_report_carries_the_researched_competition():
    r = client.post("/api/report", json=BODY)
    assert r.status_code == 200
    d = r.json()

    ci = d["competitive"]
    assert ci["researched"] is True
    assert ci["positioning"]
    assert ci["gaps"] and ci["differentiation"]

    # the researched entry must reach the headline competitor list, with its source
    yoodli = next(c for c in d["competitors"] if c["name"] == "Yoodli")
    assert yoodli["verified"] is True
    assert yoodli["sources"][0]["url"] == "https://yoodli.ai/pricing"
    assert yoodli["pricing"] == "$8/mo"


def test_researched_competitor_facts_survive_the_transcript_gate():
    """The anti-fabrication gate strips figures the founder never said. Competitor
    pricing comes from the web, not the founder, so it must not be stripped."""
    assert "8/mo" not in json.dumps(BODY), "the founder never mentions this price"
    d = client.post("/api/report", json=BODY).json()
    assert next(c for c in d["competitors"] if c["name"] == "Yoodli")["pricing"] == "$8/mo"


@requires_weasyprint
def test_the_pdf_includes_the_competition_and_sources():
    report = client.post("/api/report", json=BODY).json()
    r = client.post("/api/report/pdf", json=report)
    assert r.status_code == 200
    assert r.content[:5] == b"%PDF-"


def test_the_report_carries_researched_market_figures():
    """The market section used to be written only from the founder's own words.
    It now goes and looks, and a figure must trace to a fetched page."""
    body = {"profile": PROFILE, "transcript": TRANSCRIPT,
            "checklist": [{"area": "market_size", "label": "How many people",
                           "verdict": "answered", "probeCount": 1,
                           "known": "about 4,000 in my college"}]}
    d = client.post("/api/report", json=body).json()

    m = d["marketResearch"]
    assert m["researched"] is True
    assert "4,000" in m["founderEstimate"], "their own estimate must be carried through"
    assert m["whatToCount"], "it must name the cheap thing they can count"

    sized = next(f for f in m["findings"] if f["figure"])
    assert sized["sources"], "a stated figure with no source is the failure this prevents"


def test_the_report_carries_live_sector_news():
    """Funding, acquisitions and shutdowns in the founder's space, each traced to
    the page it came from."""
    d = client.post("/api/report", json=BODY).json()
    live = d["live"]

    assert live["researched"] is True
    assert live["searchedAt"], "a sector read without a date goes stale silently"
    assert live["heat"] in ("quiet", "active", "crowded", "consolidating", "unknown")

    event = live["signals"][0]
    assert event["sources"], "an uncited event is a recollection, not news"
    assert event["soWhat"], "an event with no implication is trivia"


def test_the_report_ends_with_decisions_not_observations():
    """Founders need decisions. Every priority must be finishable, every pivot
    conditional, and a leading question must never reach them."""
    d = client.post("/api/report", json=BODY).json()
    p = d["plan"]

    assert p["oneThing"]
    assert p["thisWeek"] and all(x["doneWhen"] for x in p["thisWeek"])
    assert all("would you pay" not in q["question"].lower() for q in p["customerQuestions"])
    assert p["biggestRisk"]["killCondition"]
    assert all(x["trigger"] for x in p["pivots"]), "a pivot without a trigger is a verdict"
    assert p["readyToRaise"] in ("not_yet", "nearly", "yes")
    assert p["applyTo"], "it should say where to apply"


@pytest.mark.parametrize("route", ["/api/report", "/api/report/quick"])
def test_report_requires_answered_question(route):
    response = client.post(route, json={"profile": PROFILE, "transcript": [{"question": "q", "answer": " "}]})
    assert response.status_code == 422


@pytest.mark.parametrize("route", ["/api/report", "/api/report/quick"])
def test_report_rejects_oversized_transcript(route):
    from app.config import get_settings
    settings = get_settings()
    transcript = [{"question": "q", "answer": "answer"}] * (settings.MAX_TRANSCRIPT_TURNS + 1)
    assert client.post(route, json={"profile": PROFILE, "transcript": transcript}).status_code == 413
    transcript = [{"question": "q", "answer": "a" * (settings.MAX_ANSWER_CHARS + 1)}]
    assert client.post(route, json={"profile": PROFILE, "transcript": transcript}).status_code == 413


def test_report_requests_have_a_separate_budget_and_cors(monkeypatch):
    from app import main
    monkeypatch.setattr(main, "_REPORT_LIMIT", 1)
    monkeypatch.setattr(main, "_LIMIT", 10)
    headers = {"Origin": "http://localhost:3000"}
    payload = {"profile": PROFILE, "transcript": []}
    first = client.post("/api/report", json=payload, headers=headers)
    assert first.status_code == 422
    second = client.post("/api/report/quick", json=payload, headers=headers)
    assert second.status_code == 429
    assert second.headers["retry-after"]
    assert second.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert client.get("/health").status_code == 200


def test_rate_limiter_sweeps_idle_buckets(monkeypatch):
    from app import main
    from collections import deque
    import time
    main._HITS[("expired", "all")] = deque([time.monotonic() - 120])
    monkeypatch.setattr(main, "_LAST_SWEEP", 0.0)
    client.get("/health")
    assert ("expired", "all") not in main._HITS
