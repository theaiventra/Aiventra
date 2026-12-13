"""
Founder profiles, listings and the investor side.

Row Level Security does the real enforcing (migrations/002, tested against
Postgres separately). These tests guard what the application itself promises:
  - nothing works signed out, and every call carries the caller's own token
  - a listing can only be published with a full report and a founder profile
  - the report a listing shows is chosen by the server, never by the request
  - anyone can read published startups; only published ones; intros need an account
  - links in profiles are web links, never javascript:
"""
import jwt
import pytest
from fastapi.testclient import TestClient

from app import db, marketplace
from app.config import get_settings
from app.main import app

client = TestClient(app)
SECRET = "test-secret-not-a-real-one"

FOUNDER = "00000000-0000-0000-0000-00000000000a"
INVESTOR = "00000000-0000-0000-0000-00000000000c"
STARTUP = "11111111-0000-0000-0000-000000000001"
OTHER_STARTUP = "11111111-0000-0000-0000-000000000009"
REPORT = "22222222-0000-0000-0000-000000000001"


def auth(uid: str) -> dict:
    tok = jwt.encode({"sub": uid, "email": f"{uid[-1]}@x.com", "aud": "authenticated"},
                     SECRET, algorithm="HS256")
    return {"Authorization": f"Bearer {tok}"}


class FakeDB:
    """Just enough PostgREST: eq., in.(), is.true/null, order, limit. No RLS —
    that is the database's job and is tested against real Postgres."""

    def __init__(self):
        self.t: dict[str, list[dict]] = {}
        self.tokens: list[str] = []
        self.calls: list[tuple] = []

    def rows(self, table):
        return self.t.setdefault(table, [])

    @staticmethod
    def _match(row, params):
        for k, v in (params or {}).items():
            if k in ("select", "order", "limit", "on_conflict"):
                continue
            val = row.get(k)
            if v.startswith("eq."):
                if str(val) != v[3:]:
                    return False
            elif v.startswith("in.("):
                if str(val) not in v[4:-1].split(","):
                    return False
            elif v == "is.true":
                if val is not True:
                    return False
            elif v == "is.null":
                if val is not None:
                    return False
        return True

    async def select(self, table, token, params=None):
        self.tokens.append(token); self.calls.append(("select", table, params))
        out = [dict(r) for r in self.rows(table) if self._match(r, params)]
        if params and params.get("limit"):
            out = out[: int(params["limit"])]
        return out

    async def insert(self, table, rows, token):
        self.tokens.append(token); self.calls.append(("insert", table, rows))
        rows = rows if isinstance(rows, list) else [rows]
        made = []
        for r in rows:
            r = {"id": f"{table}-{len(self.rows(table)) + 1}", "created_at": "2026-12-03", **r}
            self.rows(table).append(r); made.append(dict(r))
        return made

    async def upsert(self, table, row, token, on_conflict):
        self.tokens.append(token); self.calls.append(("upsert", table, row))
        for r in self.rows(table):
            if r.get(on_conflict) == row.get(on_conflict):
                r.update(row)
                return [dict(r)]
        self.rows(table).append(dict(row))
        return [dict(row)]

    async def update(self, table, token, params, patch):
        self.tokens.append(token); self.calls.append(("update", table, params, patch))
        hit = [r for r in self.rows(table) if self._match(r, params)]
        for r in hit:
            r.update(patch)
        return [dict(r) for r in hit]


@pytest.fixture
def fake(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "supabase_url", "https://example.supabase.co")
    monkeypatch.setattr(s, "supabase_anon_key", "anon-key")
    monkeypatch.setattr(s, "supabase_jwt_secret", SECRET)
    f = FakeDB()
    for name in ("select", "insert", "upsert", "update"):
        monkeypatch.setattr(db, name, getattr(f, name))
    f.rows("startups").append({"id": STARTUP, "user_id": FOUNDER, "name": "Alpha",
                               "archived_at": None, "updated_at": "2026-12-03"})
    f.rows("startup_versions").append({"startup_id": STARTUP, "version_no": 1, "name": "Alpha",
                                       "one_liner": "Payroll for kiranas", "industry": "FinTech",
                                       "stage": "mvp", "target_customer": "kirana owners"})
    return f


def add_report(f, overall=7.4, rid=REPORT, sid=STARTUP, uid=FOUNDER):
    f.rows("reports").append({"id": rid, "startup_id": sid, "user_id": uid, "kind": "full",
                              "overall": overall, "headline": "Strong", "created_at": "2026-12-03",
                              "body": {"id": "r", "overall": overall}})


LISTING = {"startupId": STARTUP, "name": "Alpha", "oneLiner": "Payroll for kiranas",
           "sector": "FinTech", "stage": "mvp"}


# ---------- the boundary ----------

def test_every_new_endpoint_refuses_anonymous_callers():
    for path in ("/api/founder", "/api/investor/me"):
        assert client.get(path).status_code in (401, 422), path
    for path, body in (("/api/founder/profile", {"fullName": "x"}),
                       ("/api/founder/listing", LISTING),
                       ("/api/investor/profile", {"fullName": "x"}),
                       ("/api/investor/intro", {"startupId": STARTUP})):
        assert client.post(path, json=body).status_code in (401, 422), path


def test_every_database_call_carries_the_callers_own_token(fake):
    add_report(fake)
    h = auth(FOUNDER)
    client.post("/api/founder/profile", headers=h, json={"fullName": "Ojus"})
    client.post("/api/founder/listing", headers=h, json={**LISTING, "published": True})
    client.get("/api/founder", headers=h)
    tok = h["Authorization"].split(" ")[1]
    assert fake.tokens and all(t == tok for t in fake.tokens)


# ---------- founder side ----------

def test_overview_prefills_a_new_listing_from_the_interview(fake):
    add_report(fake)
    r = client.get("/api/founder", headers=auth(FOUNDER))
    assert r.status_code == 200, r.text
    s = r.json()["startups"][0]
    assert s["listing"] is None
    assert s["defaults"]["oneLiner"] == "Payroll for kiranas"
    assert s["defaults"]["sector"] == "FinTech"
    assert s["latestReport"]["tier"] == 1


def test_publishing_needs_a_full_report(fake):
    client.post("/api/founder/profile", headers=auth(FOUNDER), json={"fullName": "Ojus"})
    r = client.post("/api/founder/listing", headers=auth(FOUNDER),
                    json={**LISTING, "published": True})
    assert r.status_code == 409
    assert "full analysis" in r.json()["detail"]


def test_publishing_needs_a_founder_profile(fake):
    add_report(fake)
    r = client.post("/api/founder/listing", headers=auth(FOUNDER),
                    json={**LISTING, "published": True})
    assert r.status_code == 409
    assert "founder profile" in r.json()["detail"]


def test_a_draft_saves_without_a_report(fake):
    r = client.post("/api/founder/listing", headers=auth(FOUNDER), json=LISTING)
    assert r.status_code == 200, r.text
    assert r.json()["published"] is False


def test_the_listed_report_is_chosen_by_the_server(fake):
    add_report(fake)
    client.post("/api/founder/profile", headers=auth(FOUNDER), json={"fullName": "Ojus"})
    r = client.post("/api/founder/listing", headers=auth(FOUNDER),
                    json={**LISTING, "published": True,
                          "reportId": "99999999-0000-0000-0000-000000000000",
                          "tractionVerified": True})
    assert r.status_code == 200, r.text
    row = fake.rows("startup_listings")[0]
    assert row["report_id"] == REPORT
    assert "traction_verified" not in row, "a founder must not be able to verify themselves"


def test_you_cannot_list_a_startup_that_is_not_yours(fake):
    r = client.post("/api/founder/listing", headers=auth(FOUNDER),
                    json={**LISTING, "startupId": OTHER_STARTUP})
    assert r.status_code == 404


def test_a_bad_id_never_reaches_the_database(fake):
    r = client.post("/api/founder/listing", headers=auth(FOUNDER),
                    json={**LISTING, "startupId": "x&published=is.true"})
    assert r.status_code == 404
    assert not any(c[1] == "startup_listings" for c in fake.calls)


@pytest.mark.parametrize("bad", ["javascript:alert(1)", "JavaScript:alert(1)",
                                 "data:text/html,x", 'https://x.com" onmouseover="x'])
def test_links_must_be_web_links(fake, bad):
    r = client.post("/api/founder/profile", headers=auth(FOUNDER),
                    json={"fullName": "Ojus", "linkedinUrl": bad})
    assert r.status_code == 422


def test_a_bare_domain_becomes_a_link(fake):
    r = client.post("/api/founder/profile", headers=auth(FOUNDER),
                    json={"fullName": "Ojus", "linkedinUrl": "linkedin.com/in/ojus"})
    assert r.json()["linkedinUrl"] == "https://linkedin.com/in/ojus"


def test_a_rerun_keeps_the_published_version_until_explicit_publish(fake, monkeypatch):
    """Saving a new private analysis must not publish it automatically."""
    import asyncio
    from app import main, memory
    from app.auth import Principal
    from app.models import StartupProfile

    NEW = "22222222-0000-0000-0000-000000000002"

    async def fake_save_report(who, startup_id, session_id, report, kind):
        return NEW
    monkeypatch.setattr(memory, "save_report", fake_save_report)
    fake.rows("startup_listings").append({"startup_id": STARTUP, "user_id": FOUNDER,
                                          "report_id": REPORT, "published": True})
    req = main.SaveRunRequest.model_construct(
        profile=StartupProfile(name="Alpha", oneLiner="Payroll for kiranas"),
        checklist=[], depth="full", archetype="seed_vc", report=object(), quick=None,
        startupId=STARTUP, questionsAsked=10, finishedEarly=False, trigger=None,
        preparingFor="", deadlineOn=None)
    who = Principal(FOUNDER, "a@x.com", "tok")
    out = asyncio.run(main.save_run(req, who))
    assert out["reportId"] == NEW
    assert fake.rows("startup_listings")[0]["report_id"] == REPORT


# ---------- investor side: open to everyone ----------

def make_investor(fake):
    fake.rows("investors").append({"user_id": INVESTOR, "full_name": "Iva",
                                   "contact_email": "iva@x.com"})


def publish(fake, overall=7.4):
    add_report(fake, overall)
    fake.rows("founder_profiles").append({"user_id": FOUNDER, "full_name": "Ojus",
                                          "role": "Founder"})
    fake.rows("startup_listings").append({"startup_id": STARTUP, "user_id": FOUNDER,
                                          "report_id": REPORT, "published": True,
                                          "name": "Alpha", "sector": "FinTech"})


def test_anyone_can_browse_without_an_account(fake):
    publish(fake, overall=5.5)
    r = client.get("/api/investor/startups")
    assert r.status_code == 200, r.text
    card = r.json()["startups"][0]
    assert card["name"] == "Alpha" and card["tier"] == 2
    assert card["founder"]["name"] == "Ojus"
    assert "body" not in card, "cards must not carry the whole report"
    # a signed-out visitor reads through the anon key, i.e. the database's anon role
    assert fake.tokens and all(t == "anon-key" for t in fake.tokens)


def test_anyone_can_open_the_full_report(fake):
    publish(fake)
    r = client.get(f"/api/investor/startups/{STARTUP}")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["report"]["overall"] == 7.4
    assert body["founder"]["fullName"] == "Ojus"
    assert body["introSent"] is False


def test_a_signed_in_visitor_reads_with_their_own_token(fake):
    publish(fake)
    h = auth(INVESTOR)
    client.get("/api/investor/startups", headers=h)
    tok = h["Authorization"].split(" ")[1]
    assert all(t == tok for t in fake.tokens)


def test_an_unlisted_startup_is_not_found(fake):
    r = client.get(f"/api/investor/startups/{STARTUP}")
    assert r.status_code == 404


def test_an_intro_needs_an_account(fake):
    publish(fake)
    r = client.post("/api/investor/intro", json={"startupId": STARTUP, "fullName": "Iva"})
    assert r.status_code == 401


def test_the_first_intro_needs_a_name(fake):
    publish(fake)
    r = client.post("/api/investor/intro", headers=auth(INVESTOR), json={"startupId": STARTUP})
    assert r.status_code == 422
    assert not fake.rows("intro_requests")


def test_the_first_intro_saves_who_is_asking(fake):
    publish(fake)
    r = client.post("/api/investor/intro", headers=auth(INVESTOR), json={
        "startupId": STARTUP, "message": "Keen to talk", "fullName": "Iva Rao",
        "firm": "Chennai Angels", "linkedinUrl": "linkedin.com/in/iva"})
    assert r.status_code == 200, r.text
    inv = fake.rows("investors")[0]
    assert inv["full_name"] == "Iva Rao" and inv["linkedin_url"] == "https://linkedin.com/in/iva"
    assert inv["contact_email"], "falls back to the sign-in email"
    assert fake.rows("intro_requests")[0]["founder_id"] == FOUNDER


def test_an_intro_is_sent_once(fake):
    publish(fake)
    make_investor(fake)
    h = auth(INVESTOR)
    first = client.post("/api/investor/intro", headers=h,
                        json={"startupId": STARTUP, "message": "Keen to talk"})
    second = client.post("/api/investor/intro", headers=h, json={"startupId": STARTUP})
    assert first.json()["alreadySent"] is False
    assert second.json()["alreadySent"] is True
    assert len(fake.rows("intro_requests")) == 1


def test_the_founder_sees_who_asked(fake):
    publish(fake)
    make_investor(fake)
    client.post("/api/investor/intro", headers=auth(INVESTOR), json={"startupId": STARTUP})
    r = client.get("/api/founder", headers=auth(FOUNDER))
    intros = r.json()["intros"]
    assert len(intros) == 1 and intros[0]["investor"]["fullName"] == "Iva"
    assert intros[0]["startupName"] == "Alpha"


@pytest.mark.parametrize("overall,tier", [(7.0, 1), (6.9, 2), (5.0, 2), (4.9, 3), (None, None)])
def test_tiers(overall, tier):
    assert marketplace.tier_for(overall) == tier
