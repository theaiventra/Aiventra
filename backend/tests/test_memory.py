"""
Memory across sessions, and the boundary that protects it.

The rules worth guarding here are not about features. They are:
  - no raw transcript is ever stored
  - a storage failure never costs a founder the report they just earned
  - every database call carries the USER's token, never a privileged one
  - the interview still works signed out
"""
import asyncio
import jwt
import pytest
from fastapi.testclient import TestClient

from app import db, memory
from app.auth import Principal
from app.config import get_settings
from app.main import app
from app.models import AreaState, ProbeArea, StartupProfile, Verdict

client = TestClient(app)

SECRET = "test-secret-not-a-real-one"
PROFILE = StartupProfile(
    name="InternMatch", oneLiner="Helps college students find internships",
    stage="idea", targetCustomer="final-year students", industry="education",
)


def token_for(uid: str = "user-1") -> str:
    return jwt.encode({"sub": uid, "email": f"{uid}@example.com", "aud": "authenticated"},
                      SECRET, algorithm="HS256")


@pytest.fixture
def configured(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "supabase_url", "https://example.supabase.co")
    monkeypatch.setattr(s, "supabase_anon_key", "anon-key")
    monkeypatch.setattr(s, "supabase_jwt_secret", SECRET)
    return s


# ---------- the auth boundary ----------

def test_memory_endpoints_refuse_anonymous_callers():
    for path in ("/api/me", "/api/startups", "/api/memory/abc"):
        r = client.get(path)
        assert r.status_code in (401, 422), f"{path} allowed an anonymous caller"

    r = client.post("/api/memory/save", json={"profile": PROFILE.model_dump()})
    assert r.status_code in (401, 422), "saving allowed an anonymous caller"

    r = client.post("/api/evidence", json={"startupId": "x"})
    assert r.status_code in (401, 422), "evidence allowed an anonymous caller"


def test_a_forged_token_is_rejected(configured):
    forged = jwt.encode({"sub": "someone-else", "aud": "authenticated"},
                        "wrong-secret", algorithm="HS256")
    r = client.get("/api/me", headers={"Authorization": f"Bearer {forged}"})
    assert r.status_code == 401


def test_an_expired_token_says_so_rather_than_failing_silently(configured):
    stale = jwt.encode({"sub": "u", "aud": "authenticated", "exp": 1},
                       SECRET, algorithm="HS256")
    r = client.get("/api/me", headers={"Authorization": f"Bearer {stale}"})
    assert r.status_code == 401
    assert "expired" in r.json()["detail"].lower()


def test_a_valid_token_identifies_the_caller(configured):
    r = client.get("/api/me", headers={"Authorization": f"Bearer {token_for('u-42')}"})
    assert r.status_code == 200
    assert r.json()["userId"] == "u-42"


def test_the_interview_still_works_without_an_account():
    """The aha moment must land before the signup wall, or nobody reaches it."""
    r = client.post("/api/interview/start", json={"profile": PROFILE.model_dump()})
    assert r.status_code in (200, 503), "signing in must not be required to start"


def test_saving_is_refused_cleanly_when_storage_is_not_set_up(configured, monkeypatch):
    monkeypatch.setattr(db, "configured", lambda: False)
    r = client.post("/api/memory/save",
                    headers={"Authorization": f"Bearer {token_for()}"},
                    json={"profile": PROFILE.model_dump()})
    assert r.status_code == 503


# ---------- every call must carry the user's own token ----------

def test_the_database_is_always_called_with_the_users_token(configured, monkeypatch):
    """Row Level Security only protects anything if we pass the user's JWT. Using
    a privileged key here would bypass the database's own guarantee, which is the
    whole reason rule 1 cannot recur."""
    seen: list[str] = []

    async def fake_insert(table, rows, token):
        seen.append(token)
        payload = rows if isinstance(rows, list) else [rows]
        return [{**p, "id": f"{table}-id", "version_no": 1} for p in payload]

    async def fake_select(table, token, params=None):
        seen.append(token)
        return []

    async def fake_update(table, token, params, patch):
        seen.append(token)
        return [{"id": "x", **patch}]

    monkeypatch.setattr(db, "insert", fake_insert)
    monkeypatch.setattr(db, "select", fake_select)
    monkeypatch.setattr(db, "update", fake_update)

    tok = token_for("u-9")
    r = client.post("/api/memory/save", headers={"Authorization": f"Bearer {tok}"},
                    json={"profile": PROFILE.model_dump(), "questionsAsked": 20})
    assert r.status_code == 200, r.text
    assert seen, "no database calls were made"
    assert all(t == tok for t in seen), "a call used something other than the user's token"


# ---------- what is stored, and what is not ----------

def run(coro):
    return asyncio.run(coro)


def test_no_raw_answer_is_ever_written(monkeypatch, configured):
    """The promise: a short fact per area, never the founder's words."""
    captured: list[dict] = []

    async def fake_insert(table, rows, token):
        captured.extend(rows if isinstance(rows, list) else [rows])
        return rows if isinstance(rows, list) else [rows]

    monkeypatch.setattr(db, "insert", fake_insert)

    secret = "we are secretly pivoting to defence contracts next quarter"
    checklist = [
        AreaState(area=ProbeArea.PROBLEM_EVIDENCE, label="The problem",
                  verdict=Verdict.ANSWERED, probeCount=1,
                  known="students apply widely and hear nothing",
                  evidenceQuote=secret),
        AreaState(area=ProbeArea.TRACTION, label="Early results",
                  verdict=Verdict.NOT_RESEARCHED, probeCount=1),
    ]
    who = Principal("u-1", "u@example.com", token_for())
    n = run(memory.save_facts(who, "s-1", "st-1", checklist))

    assert n == 2
    blob = str(captured)
    assert secret not in blob, "a verbatim answer reached the database"
    assert "students apply widely" in blob, "the extracted fact should be kept"


def _screened_report():
    from app import screening
    from app.models import Report, Turn
    transcript = [Turn(area=ProbeArea.PROBLEM_EVIDENCE, question="Q",
                       answer="I spoke to 14 final-year students about it.")]
    raw = {i.id: {"answer": "no"} for i in screening.CHECKLIST}
    raw["N2"] = {"answer": "yes", "quote": "I spoke to 14 final-year students"}
    return Report(id="r", profile=PROFILE, createdAt="today", overall=5.0,
                  screening=screening.score(raw, PROFILE, transcript))


def test_screening_answers_are_saved_without_the_founders_words(monkeypatch, configured):
    """One row per question, so a trend is a query. The quoted proof stays in the
    report body and never reaches this table."""
    written: dict[str, list[dict]] = {}

    async def fake_insert(table, rows, token):
        payload = rows if isinstance(rows, list) else [rows]
        written.setdefault(table, []).extend(payload)
        return [{**p, "id": f"{table}-id"} for p in payload]

    async def fake_select(table, token, params=None):
        return []

    monkeypatch.setattr(db, "insert", fake_insert)
    monkeypatch.setattr(db, "select", fake_select)

    report = _screened_report()
    run(memory.save_report(Principal("u-1", "e", token_for()), "st-1", "s-1", report, "full"))

    rows = written["screening_answers"]
    assert len(rows) == 35
    n2 = next(r for r in rows if r["item_id"] == "N2")
    assert (n2["answer"], n2["points"], n2["weight"]) == ("yes", 3, 3)
    assert n2["report_id"] == "reports-id" and n2["user_id"] == "u-1"
    assert all(r["checklist_version"] == "v1" for r in rows)
    assert "14 final-year students" not in str(rows), "the founder's words reached the table"


def test_a_missing_screening_table_never_fails_the_save(monkeypatch, configured):
    """Migration 005 may not have been run on a live database yet. The report is
    already written by then, so the save must still succeed."""
    async def fake_insert(table, rows, token):
        if table == "screening_answers":
            raise RuntimeError("404: relation does not exist")
        payload = rows if isinstance(rows, list) else [rows]
        return [{**p, "id": f"{table}-id"} for p in payload]

    async def fake_select(table, token, params=None):
        return []

    monkeypatch.setattr(db, "insert", fake_insert)
    monkeypatch.setattr(db, "select", fake_select)

    saved = run(memory.save_report(Principal("u-1", "e", token_for()), "st-1", "s-1",
                                   _screened_report(), "full"))
    assert saved == "reports-id"


def test_an_old_report_with_no_screening_writes_no_rows(monkeypatch, configured):
    from app.models import Report
    tables: list[str] = []

    async def fake_insert(table, rows, token):
        tables.append(table)
        payload = rows if isinstance(rows, list) else [rows]
        return [{**p, "id": f"{table}-id"} for p in payload]

    async def fake_select(table, token, params=None):
        return []

    monkeypatch.setattr(db, "insert", fake_insert)
    monkeypatch.setattr(db, "select", fake_select)
    old = Report(id="r", profile=PROFILE, createdAt="today", overall=5.0)
    run(memory.save_report(Principal("u-1", "e", token_for()), "st-1", "s-1", old, "full"))
    assert "screening_answers" not in tables


def test_an_honest_unknown_is_flagged_so_progress_is_measurable(monkeypatch, configured):
    captured: list[dict] = []

    async def fake_insert(table, rows, token):
        captured.extend(rows)
        return rows

    monkeypatch.setattr(db, "insert", fake_insert)
    checklist = [
        AreaState(area=ProbeArea.MARKET_SIZE, label="How many people",
                  verdict=Verdict.NOT_RESEARCHED, probeCount=1),
        AreaState(area=ProbeArea.PROBLEM_EVIDENCE, label="The problem",
                  verdict=Verdict.ANSWERED, probeCount=1, known="spoke to 12 students"),
    ]
    run(memory.save_facts(Principal("u", "e", token_for()), "s", "st", checklist))

    unknowns = [c for c in captured if c["is_unknown"]]
    assert len(unknowns) == 1
    assert unknowns[0]["area"] == "market_size"


# ---------- versions and pivots ----------

def _version_harness(monkeypatch, previous: dict | None):
    writes: list[dict] = []

    async def fake_select(table, token, params=None):
        if table == "startup_versions":
            return [previous] if previous else []
        return [{"id": "st-1", "user_id": "u", "name": "InternMatch"}]

    async def fake_insert(table, rows, token):
        row = rows if isinstance(rows, dict) else rows[0]
        writes.append({"table": table, **row})
        return [{**row, "id": f"{table}-1"}]

    monkeypatch.setattr(db, "select", fake_select)
    monkeypatch.setattr(db, "insert", fake_insert)
    return writes


def test_a_changed_one_liner_is_recorded_as_a_pivot(monkeypatch, configured):
    writes = _version_harness(monkeypatch, {
        "id": "v1", "version_no": 1, "name": "InternMatch",
        "one_liner": "Helps students find internships",
        "industry": "education", "stage": "idea",
        "target_customer": "final-year students",
    })
    moved = PROFILE.model_copy(update={
        "oneLiner": "Helps colleges run their placement process"})
    run(memory.ensure_startup(Principal("u", "e", token_for()), moved))

    versions = [w for w in writes if w["table"] == "startup_versions"]
    assert len(versions) == 1
    assert versions[0]["change_kind"] == "pivot"
    assert versions[0]["version_no"] == 2


def test_an_unchanged_profile_does_not_create_a_new_version(monkeypatch, configured):
    writes = _version_harness(monkeypatch, {
        "id": "v1", "version_no": 1, "name": "InternMatch",
        "one_liner": "Helps college students find internships",
        "industry": "education", "stage": "idea",
        "target_customer": "final-year students",
    })
    run(memory.ensure_startup(Principal("u", "e", token_for()), PROFILE))
    assert not [w for w in writes if w["table"] == "startup_versions"], \
        "re-running an interview must not invent a version"


def test_a_renamed_startup_is_a_rename_not_a_pivot(monkeypatch, configured):
    writes = _version_harness(monkeypatch, {
        "id": "v1", "version_no": 1, "name": "OldName",
        "one_liner": "Helps college students find internships",
        "industry": "education", "stage": "idea",
        "target_customer": "final-year students",
    })
    run(memory.ensure_startup(Principal("u", "e", token_for()), PROFILE))
    versions = [w for w in writes if w["table"] == "startup_versions"]
    assert versions and versions[0]["change_kind"] == "rename"


# ---------- the briefing a returning founder gets ----------

def test_the_briefing_is_empty_for_a_first_time_founder():
    assert memory.as_briefing({"sessionCount": 0}) == ""
    assert memory.as_briefing({}) == ""


def test_the_briefing_carries_facts_unknowns_commitments_and_pivots():
    text = memory.as_briefing({
        "sessionCount": 2,
        "lastKnownFacts": [
            {"area": "customer_specificity", "fact": "final-year CSE students", "is_unknown": False},
            {"area": "market_size", "fact": None, "is_unknown": True},
        ],
        "openCommitments": [{"text": "Speak to ten students outside your course"}],
        "pivots": [{"pivot_reason": "colleges have the budget, students do not"}],
    })
    assert "final-year CSE students" in text
    assert "market_size" in text
    assert "Speak to ten students" in text
    assert "colleges have the budget" in text


# ---------- ES256: what Supabase issues today ----------

def test_es256_tokens_are_verified(configured, monkeypatch):
    """Supabase signs with ES256 now. Without the `cryptography` package every
    signed-in request failed with "Could not verify your session", while every
    other test passed. This signs a real ES256 token and checks it is accepted."""
    from cryptography.hazmat.primitives.asymmetric import ec
    from app import auth

    key = ec.generate_private_key(ec.SECP256R1())
    tok = jwt.encode({"sub": "u-es", "email": "e@x.com", "aud": "authenticated"},
                     key, algorithm="ES256", headers={"kid": "k1"})

    class FakeJWKS:
        def get_signing_key_from_jwt(self, _t):
            class K: pass
            k = K(); k.key = key.public_key()
            return k

    auth._jwks_client.cache_clear()
    monkeypatch.setattr(auth, "_jwks_client", lambda: FakeJWKS())
    r = client.get("/api/me", headers={"Authorization": f"Bearer {tok}"})
    assert r.status_code == 200, r.text
    assert r.json()["userId"] == "u-es"


def test_requirements_install_the_crypto_backend():
    """The deploy installs requirements.txt into a bare image. ES256 needs
    cryptography, which only arrives through pyjwt[crypto]."""
    from pathlib import Path
    req = (Path(__file__).resolve().parents[1] / "requirements.txt").read_text()
    assert "pyjwt[crypto]" in req.lower() or "cryptography" in req.lower()


def test_health_says_whether_sign_ins_can_be_checked():
    body = client.get("/health").json()
    assert set(body["auth"]) == {"supabase", "es256", "hs256"}


def test_saved_report_recovery_uses_owner_filter(configured, monkeypatch):
    body = {"id": "report-abc", "overall": 5}
    async def fake_select(table, token, params):
        assert table == "reports"
        assert params["user_id"] == "eq.user-1"
        assert params["body->>id"] == "eq.report-abc"
        assert token == token_for()
        return [{"user_id": "user-1", "body": body}]
    monkeypatch.setattr(db, "select", fake_select)
    response = client.get("/api/reports/report-abc", headers={"Authorization": f"Bearer {token_for()}"})
    assert response.status_code == 200
    assert response.json() == body


def test_saved_report_location_is_owner_scoped(configured, monkeypatch):
    async def fake_select(table, token, params):
        assert table == "reports" and params["user_id"] == "eq.user-1"
        return [{"id": "db-report", "startup_id": "startup-1", "user_id": "user-1", "body": {"id": "report-abc"}}]
    monkeypatch.setattr(db, "select", fake_select)
    response = client.get("/api/reports/report-abc/location", headers={"Authorization": f"Bearer {token_for()}"})
    assert response.status_code == 200
    assert response.json() == {"reportId": "db-report", "startupId": "startup-1"}
    assert client.get("/api/reports/report-abc/location").status_code == 401


def test_saved_report_requires_authentication():
    assert client.get("/api/reports/report-abc").status_code == 401


def test_saved_report_other_owner(configured, monkeypatch):
    async def fake_select(*args, **kwargs):
        return [{"user_id": "another-user", "body": {"id": "report-abc"}}]
    monkeypatch.setattr(db, "select", fake_select)
    assert client.get("/api/reports/report-abc", headers={"Authorization": f"Bearer {token_for()}"}).status_code == 404
