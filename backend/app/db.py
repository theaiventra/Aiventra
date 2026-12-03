"""
Talking to Supabase over PostgREST.

Why not the supabase client library: this is a handful of HTTP calls, httpx is
already a dependency, and every third-party call here is guarded the same way as
the rest of the codebase (rule 4). One fewer dependency to break on a Python
upgrade.

The important decision: **every call carries the user's own JWT**, never the
service_role key. That means Row Level Security applies to the application's own
queries. If this module has a bug that forgets a user_id filter, the database
still refuses to return another founder's rows. Belt and braces, deliberately.
"""
import logging
from typing import Any, Optional

import httpx

from .config import get_settings

log = logging.getLogger("aiventra.db")

TIMEOUT = httpx.Timeout(12.0, connect=6.0)


class NotConfigured(RuntimeError):
    """Supabase is not set up on this deployment."""


def configured() -> bool:
    s = get_settings()
    return bool(s.supabase_url and s.supabase_anon_key)


def _headers(token: str, prefer: str = "") -> dict:
    s = get_settings()
    h = {
        "apikey": s.supabase_anon_key,
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }
    if prefer:
        h["Prefer"] = prefer
    return h


def _url(table: str) -> str:
    return f"{get_settings().supabase_url.rstrip('/')}/rest/v1/{table}"


async def insert(table: str, rows: Any, token: str) -> list[dict]:
    """Insert one row or many. Returns what was written."""
    if not configured():
        raise NotConfigured("Supabase is not configured.")
    payload = rows if isinstance(rows, list) else [rows]
    if not payload:
        return []
    async with httpx.AsyncClient(timeout=TIMEOUT) as c:
        r = await c.post(_url(table), json=payload,
                         headers=_headers(token, "return=representation"))
    if r.status_code >= 400:
        log.warning("insert into %s failed: %s %s", table, r.status_code, r.text[:300])
        r.raise_for_status()
    return r.json() if r.content else []


async def upsert(table: str, row: dict, token: str, on_conflict: str) -> list[dict]:
    """Insert, or update the row that already has this key. Row Level Security
    still applies to both halves, so a user can only ever upsert their own row."""
    if not configured():
        raise NotConfigured("Supabase is not configured.")
    async with httpx.AsyncClient(timeout=TIMEOUT) as c:
        r = await c.post(_url(table), json=[row], params={"on_conflict": on_conflict},
                         headers=_headers(token, "resolution=merge-duplicates,return=representation"))
    if r.status_code >= 400:
        log.warning("upsert into %s failed: %s %s", table, r.status_code, r.text[:300])
        r.raise_for_status()
    return r.json() if r.content else []


async def select(table: str, token: str, params: Optional[dict] = None) -> list[dict]:
    if not configured():
        raise NotConfigured("Supabase is not configured.")
    async with httpx.AsyncClient(timeout=TIMEOUT) as c:
        r = await c.get(_url(table), params=params or {}, headers=_headers(token))
    if r.status_code >= 400:
        log.warning("select from %s failed: %s %s", table, r.status_code, r.text[:300])
        r.raise_for_status()
    return r.json() if r.content else []


async def update(table: str, token: str, params: dict, patch: dict) -> list[dict]:
    if not configured():
        raise NotConfigured("Supabase is not configured.")
    async with httpx.AsyncClient(timeout=TIMEOUT) as c:
        r = await c.patch(_url(table), params=params, json=patch,
                          headers=_headers(token, "return=representation"))
    if r.status_code >= 400:
        log.warning("update %s failed: %s %s", table, r.status_code, r.text[:300])
        r.raise_for_status()
    return r.json() if r.content else []
