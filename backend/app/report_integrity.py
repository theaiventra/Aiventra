"""Server-side report content signatures.

A signature proves the generated report has not changed; it does not validate
founder statements, establish ownership of a startup, or prove AI accuracy.
Legacy reports remain viewable and are simply unsigned. No secret is ever
sent to the browser. Configure a stable secret shared across backend instances.

What is signed is the report's own JSON, not a re-export through today's
models. So adding, renaming or removing a field in models.py later never
invalidates a report that was signed and stored earlier. Empty values are left
out of the signed text, so a new field that defaults to empty is harmless too.
"""
import hashlib
import hmac
import json
from typing import Any, Literal

from .config import get_settings
from .models import QuickReport, Report

Integrity = Literal["verified", "unverified", "invalid"]
_VERSION = "v2:"


def _canonical(value: Any) -> Any:
    """The same report must give the same text after a trip through the
    browser (5.0 becomes 5) or the database, and after empty fields are added."""
    if isinstance(value, dict):
        out = {str(k): _canonical(v) for k, v in value.items()}
        return {k: v for k, v in out.items() if not (v is None or v == "" or v == [] or v == {})}
    if isinstance(value, (list, tuple)):
        return [_canonical(v) for v in value]
    if isinstance(value, float) and value.is_integer():
        return int(value)
    return value


def _payload(report: Report | QuickReport | dict) -> bytes:
    data = report if isinstance(report, dict) else report.model_dump(mode="json")
    data = {k: v for k, v in data.items() if k != "signature"}
    return json.dumps(_canonical(data), sort_keys=True, separators=(",", ":"),
                      ensure_ascii=False, allow_nan=False).encode("utf-8")


def _digest(report: Report | QuickReport | dict, secret: str) -> str:
    return _VERSION + hmac.new(secret.encode("utf-8"), _payload(report), hashlib.sha256).hexdigest()


def sign(report: Report | QuickReport):
    secret = get_settings().report_signing_secret
    if secret:
        report.signature = _digest(report, secret)
    return report


def status(report) -> Integrity:
    if isinstance(report, dict):
        signature = report.get("signature")
    elif isinstance(report, (Report, QuickReport)):
        signature = report.signature
    else:
        return "unverified"
    if not signature:
        return "unverified"
    secret = get_settings().report_signing_secret
    if not secret:
        return "unverified"
    try:
        ok = isinstance(signature, str) and hmac.compare_digest(
            signature.encode("utf-8"), _digest(report, secret).encode("utf-8"))
    except (ValueError, TypeError, RecursionError):
        return "invalid"
    return "verified" if ok else "invalid"
