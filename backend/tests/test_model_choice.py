"""
Choosing the Claude model and effort from the website (Settings -> AI model).

The browser sends its choice as headers; a passcode set on the server decides
whether it is honoured. No network: the model layer is replaced by recorders that
note which chain and effort each call would have used.
"""
import asyncio

import pytest
from fastapi.testclient import TestClient

from app import evaluator, model_client, questioner
from app.config import get_settings
from app.main import app

client = TestClient(app)

PROFILE = {
    "name": "Aiventra",
    "oneLiner": "An AI startup consultant that interviews founders.",
    "industry": "B2B SaaS", "stage": "idea",
    "targetCustomer": "Pre-seed founders", "team": "Solo", "country": "India",
}
PASS = "a long passcode nobody guesses"
OPUS, SONNET, HAIKU = (model_client.MODEL_OPTIONS[k]["id"] for k in ("opus", "sonnet", "haiku"))


@pytest.fixture(autouse=True)
def server(monkeypatch):
    from app import main
    main._HITS.clear()
    s = get_settings()
    monkeypatch.setattr(s, "model_picker_passcode", PASS)
    monkeypatch.setattr(s, "model_picker_open", False)
    monkeypatch.setattr(s, "model_chain", [SONNET, HAIKU])
    monkeypatch.setattr(s, "evaluator_chain", [HAIKU])
    yield
    main._HITS.clear()


@pytest.fixture
def seen(monkeypatch):
    """What each model call would have used, read inside the request."""
    calls: list[dict] = []

    async def question(*a, **k):
        calls.append({"role": "main", "chain": model_client.chain_for("main"),
                      "effort": model_client.effort_for("main")})
        return {"question": "What problem are you solving?",
                "options": ["I have this problem myself", "I have spoken to people who have it"]}

    async def check(*a, **k):
        assert k.get("role") == "checker"
        calls.append({"role": "checker", "chain": model_client.chain_for("checker"),
                      "effort": model_client.effort_for("checker")})
        return {"verdict": "answered", "missing": "", "quote": "", "followup": ""}

    monkeypatch.setattr(questioner, "complete_json", question)
    monkeypatch.setattr(evaluator, "complete_json", check)
    return calls


def _start(headers=None):
    return client.post("/api/interview/start", json={"profile": PROFILE}, headers=headers or {})


def test_the_models_endpoint_offers_only_the_fixed_claude_models():
    body = client.get("/api/models").json()
    assert [m["key"] for m in body["models"]] == ["opus", "sonnet", "haiku"]
    assert body["efforts"] == ["low", "medium", "high", "xhigh", "max"]
    assert body["mode"] == "passcode" and body["unlocked"] is False
    assert body["defaults"]["model"] == "Claude Sonnet 5.5"
    assert body["defaults"]["checker"] == "Claude Haiku 5.5"
    assert client.get("/api/models", headers={"X-Aiventra-Passcode": PASS}).json()["unlocked"] is True
    assert client.get("/api/models", headers={"X-Aiventra-Passcode": "nope"}).json()["unlocked"] is False


def test_without_a_choice_the_server_defaults_are_used(seen):
    assert _start().status_code == 200
    assert seen[0]["chain"] == [SONNET, HAIKU]
    assert seen[0]["effort"] == model_client.ANTHROPIC_EFFORT


def test_the_chosen_model_and_effort_reach_the_model_calls(seen):
    r = _start({"X-Aiventra-Passcode": PASS, "X-Aiventra-Model": "opus",
                "X-Aiventra-Model-Effort": "high"})
    assert r.status_code == 200
    # The chosen model goes first; the configured chain stays behind it as backup.
    assert seen[0]["chain"] == [OPUS, SONNET, HAIKU]
    assert seen[0]["effort"] == "high"


def test_the_answer_checker_has_its_own_model_and_effort(seen):
    start = _start().json()
    headers = {"X-Aiventra-Passcode": PASS, "X-Aiventra-Model-Effort": "max",
               "X-Aiventra-Checker": "sonnet", "X-Aiventra-Checker-Effort": "medium"}
    r = client.post("/api/interview/turn", headers=headers, json={
        "profile": PROFILE, "checklist": start["checklist"],
        "transcript": [{"area": start["reply"]["area"], "question": start["reply"]["text"]}],
        "answer": "I interviewed twelve founders last month and nine had this problem.",
    })
    assert r.status_code == 200
    check = next(c for c in seen if c["role"] == "checker")
    assert check["chain"] == [SONNET, HAIKU] and check["effort"] == "medium"
    # The main model was left on the server default, with the effort chosen for it.
    ask = [c for c in seen if c["role"] == "main"][-1]
    assert ask["chain"] == [SONNET, HAIKU] and ask["effort"] == "max"


def test_a_wrong_passcode_is_refused_before_any_model_is_called(seen):
    r = _start({"X-Aiventra-Passcode": "guess", "X-Aiventra-Model": "opus"})
    assert r.status_code == 403
    assert "passcode" in r.json()["detail"]
    assert seen == []


def test_a_choice_is_refused_when_the_server_has_no_passcode(monkeypatch, seen):
    monkeypatch.setattr(get_settings(), "model_picker_passcode", "")
    r = _start({"X-Aiventra-Passcode": PASS, "X-Aiventra-Model": "opus"})
    assert r.status_code == 403 and "turned off" in r.json()["detail"]
    assert client.get("/api/models").json()["mode"] == "off"


def test_open_mode_lets_anyone_choose_without_a_passcode(monkeypatch, seen):
    monkeypatch.setattr(get_settings(), "model_picker_passcode", "")
    monkeypatch.setattr(get_settings(), "model_picker_open", True)
    assert _start({"X-Aiventra-Model": "haiku"}).status_code == 200
    assert seen[0]["chain"] == [HAIKU, SONNET]


@pytest.mark.parametrize("header,value", [
    ("X-Aiventra-Model", "gpt-5"),
    ("X-Aiventra-Model", "anthropic:claude-opus-5-5"),   # a key, never a raw model ID
    ("X-Aiventra-Checker", "fable"),
    ("X-Aiventra-Model-Effort", "ultra"),
    ("X-Aiventra-Checker-Effort", "0"),
])
def test_anything_outside_the_fixed_lists_is_rejected(seen, header, value):
    r = _start({"X-Aiventra-Passcode": PASS, header: value})
    assert r.status_code == 422
    assert seen == []


def test_one_requests_choice_never_reaches_the_next_request(seen):
    _start({"X-Aiventra-Passcode": PASS, "X-Aiventra-Model": "opus",
            "X-Aiventra-Model-Effort": "max"})
    _start()
    assert seen[0]["chain"][0] == OPUS
    assert seen[1]["chain"] == [SONNET, HAIKU]
    assert seen[1]["effort"] == model_client.ANTHROPIC_EFFORT


def test_effort_sets_the_claude_request_and_its_room_to_think(monkeypatch):
    monkeypatch.setattr(get_settings(), "anthropic_key", "test-key")
    bodies = []

    async def fake(model, system, prompt, max_tokens, temperature):
        bodies.append(model_client._anthropic_body(model, system, prompt, max_tokens))
        return "ok"
    monkeypatch.setattr(model_client, "_anthropic", fake)

    async def run():
        model_client.use_choice(model_client.Choice(main="opus", main_effort="max",
                                                    checker_effort="low"))
        await model_client.complete("p", max_tokens=400)
        await model_client.complete("p", role="checker", max_tokens=400)
    asyncio.run(run())

    main, checker = bodies
    assert main["model"] == "claude-opus-5-5"
    assert main["output_config"] == {"effort": "max"}
    assert main["max_tokens"] == 400 + model_client.EFFORT_HEADROOM["max"]
    assert checker["model"] == "claude-haiku-5-5"
    assert checker["output_config"] == {"effort": "low"}
    assert checker["max_tokens"] == 400 + model_client.THINKING_HEADROOM


def test_deeper_effort_gets_a_longer_timeout(monkeypatch):
    monkeypatch.setattr(get_settings(), "anthropic_key", "test-key")
    timeouts = []

    class FakeResponse:
        status_code = 200
        headers: dict = {}
        def raise_for_status(self): pass
        def json(self): return {"stop_reason": "end_turn",
                                "content": [{"type": "text", "text": "fine"}]}

    class FakeClient:
        def __init__(self, *a, timeout=None, **k): timeouts.append(timeout)
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def post(self, url, **kw): return FakeResponse()
    monkeypatch.setattr(model_client.httpx, "AsyncClient", FakeClient)

    async def run():
        model_client.use_choice(model_client.Choice(main_effort="max"))
        await model_client.complete("p")
    asyncio.run(run())
    assert timeouts == [model_client.EFFORT_TIMEOUT["max"]]


def test_the_browser_may_send_its_token_and_its_model_choice():
    """A preflight that refuses a header blocks every request carrying it."""
    r = client.options("/api/interview/start", headers={
        "Origin": "http://localhost:3000",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": (
            "authorization,content-type,x-aiventra-passcode,x-aiventra-model,"
            "x-aiventra-model-effort,x-aiventra-checker,x-aiventra-checker-effort"),
    })
    assert r.status_code == 200


def test_health_shows_the_picker_mode_but_never_the_passcode():
    r = client.get("/health")
    assert r.json()["modelPicker"] == "passcode"
    assert PASS not in r.text
