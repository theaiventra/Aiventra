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
