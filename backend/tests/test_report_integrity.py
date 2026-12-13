from app import report_integrity as integrity
from app.config import get_settings
from app.models import Report, StartupProfile


def test_signed_report_detects_score_and_content_changes(monkeypatch):
    monkeypatch.setattr(get_settings(), "report_signing_secret", "test-only-signing-secret")
    report = Report(id="test", profile=StartupProfile(name="Test", oneLiner="Test product"),
                    createdAt="2026-12-13", overall=5)
    assert integrity.status(report) == "unverified"
    integrity.sign(report)
    assert integrity.status(report) == "verified"
    assert integrity.status(report.model_dump(mode="json")) == "verified"
    modified = report.model_dump(mode="json")
    modified["overall"] = 9
    assert integrity.status(modified) == "invalid"
    modified = report.model_dump(mode="json")
    modified["headline"] = "Different claim"
    assert integrity.status(modified) == "invalid"


def test_missing_secret_never_claims_verification(monkeypatch):
    monkeypatch.setattr(get_settings(), "report_signing_secret", "")
    report = Report(id="test", profile=StartupProfile(name="Test", oneLiner="Test product"),
                    createdAt="2026-12-13", overall=5)
    assert integrity.sign(report).signature is None
    assert integrity.status(report) == "unverified"


def _signed(monkeypatch):
    monkeypatch.setattr(get_settings(), "report_signing_secret", "test-only-signing-secret")
    return integrity.sign(Report(id="test", profile=StartupProfile(name="Test", oneLiner="Test product"),
                                 createdAt="2026-12-13", overall=5))


def test_signature_survives_browser_and_database_round_trip(monkeypatch):
    import json
    stored = json.loads(json.dumps(_signed(monkeypatch).model_dump(mode="json")))
    stored["overall"] = 5          # JavaScript writes 5.0 as 5
    assert integrity.status(stored) == "verified"
    assert integrity.status(Report.model_validate(stored)) == "verified"


def test_a_later_model_change_does_not_invalidate_stored_reports(monkeypatch):
    """Every signed report on the investor page must outlive the next edit to models.py."""
    stored = _signed(monkeypatch).model_dump(mode="json")

    class NextRelease(Report):
        addedLater: str = ""
        alsoAdded: list[str] = []

    monkeypatch.setattr(integrity, "Report", NextRelease)
    assert integrity.status(stored) == "verified"
    # ...and a report still in the browser, saved after the release.
    assert integrity.status(NextRelease.model_validate(stored)) == "verified"


def test_a_changed_secret_or_edit_is_still_caught(monkeypatch):
    stored = _signed(monkeypatch).model_dump(mode="json")
    assert integrity.status({**stored, "founder": "Someone else"}) == "invalid"
    assert integrity.status({**stored, "signature": "v1:" + "0" * 64}) == "invalid"
    monkeypatch.setattr(get_settings(), "report_signing_secret", "a-different-secret")
    assert integrity.status(stored) == "invalid"


def test_saving_a_report_with_an_unconfirmed_signature_keeps_the_report(monkeypatch):
    """Never 'run the interview again': the report is saved, just unsigned."""
    import asyncio
    from app import db, main, memory
    from app.auth import Principal

    report = _signed(monkeypatch)
    monkeypatch.setattr(get_settings(), "report_signing_secret", "rotated-secret")
    saved = {}

    async def fake_startup(who, profile, startup_id):
        return {"startup": {"id": "s1"}, "version": None}

    async def no_session(*args, **kwargs):
        return None

    monkeypatch.setattr(memory, "start_session", no_session)

    async def fake_save_report(who, startup_id, session_id, rep, kind):
        saved["signature"] = rep.signature
        return "db1"

    monkeypatch.setattr(db, "configured", lambda: True)
    monkeypatch.setattr(memory, "ensure_startup", fake_startup)
    monkeypatch.setattr(memory, "save_report", fake_save_report)
    req = main.SaveRunRequest(profile=report.profile, depth="full", report=report)
    try:
        asyncio.run(main.save_run(req, Principal("u1", "a@x.com", "tok")))
    except Exception:
        pass  # later steps of save_run are not under test here
    assert saved.get("signature", "missing") is None
