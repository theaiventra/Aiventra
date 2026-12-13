"""Server-side report content signatures.

A signature proves the generated report has not changed; it does not validate
founder statements, establish ownership of a startup, or prove AI accuracy.
Legacy reports remain viewable but are labelled unverified. No secret is ever
sent to the browser. Configure a stable secret shared across backend instances.
"""
import hashlib
import hmac
import json
from typing import Literal

from .config import get_settings
from .models import QuickReport, Report

Integrity = Literal["verified", "unverified", "invalid"]


def _payload(report: Report | QuickReport) -> bytes:
    return json.dumps(report.model_dump(mode="json", exclude={"signature"}),
                      sort_keys=True, separators=(",", ":"), ensure_ascii=False,
                      allow_nan=False).encode("utf-8")


def _digest(report: Report | QuickReport, secret: str) -> str:
    return "v1:" + hmac.new(secret.encode("utf-8"), _payload(report), hashlib.sha256).hexdigest()


def sign(report: Report | QuickReport):
    secret = get_settings().report_signing_secret
    if secret:
        report.signature = _digest(report, secret)
    return report


def status(report) -> Integrity:
    if report is None:
        return "unverified"
    if isinstance(report, dict):
        if not report.get("signature"):
            return "unverified"
        try:
            model = QuickReport if report.get("kind") == "quick" else Report
            report = model.model_validate(report)
        except (ValueError, TypeError):
            return "invalid"
    if not isinstance(report, (Report, QuickReport)) or not report.signature:
        return "unverified"
    secret = get_settings().report_signing_secret
    if not secret:
        return "unverified"
    try:
        return "verified" if hmac.compare_digest(report.signature, _digest(report, secret)) else "invalid"
    except (ValueError, TypeError):
        return "invalid"
