"""
Founder profiles, startup listings, and the investor side.

The flow:
  1. A founder finishes an interview. The report is saved (memory.save_report).
  2. On /profile they fill in their founder profile and their startup's listing,
     most of it pre-filled from the interview, and press Publish.
  3. Anyone — no account needed — browses the published cards, opens one, and
     sees the founder profile, the startup profile and the full report.
  4. A signed-in investor can ask for an intro. The founder sees who asked.

Who may read what is enforced by Row Level Security (migrations/002 and 003).
Every call carries the caller's own token, or the anon key for a signed-out
visitor, so a bug in this file cannot show anyone an unpublished startup.
"""
import logging
import re
import uuid
from typing import Any, Literal, Optional

from fastapi import HTTPException
from pydantic import BaseModel, Field, field_validator

from . import db, rejection, report_integrity
from .auth import Principal

log = logging.getLogger("aiventra.marketplace")


# ---------------------------------------------------------------- tiers

def tier_for(overall: Optional[float]) -> Optional[int]:
    """Three tiers from the overall readiness score. One definition, used by the
    cards, the filters and the profile page alike."""
    if overall is None:
        return None
    o = float(overall)
    return 1 if o >= 7 else 2 if o >= 5 else 3


# ---------------------------------------------------------------- validation

def _clean_url(v: Optional[str]) -> Optional[str]:
    """Links are rendered as <a href>. Only http(s): a javascript: link in a
    founder's profile would run in every investor's browser."""
    if v is None:
        return None
    v = v.strip()
    if not v:
        return None
    if not v.lower().startswith(("https://", "http://")):
        if re.match(r"^[a-z][a-z0-9+.-]*:", v, re.I):
            raise ValueError("Use a web address starting with https://")
        v = "https://" + v
    if any(c in v for c in ' "<>\''):
        raise ValueError("That does not look like a web address.")
    return v[:500]


URL_FIELDS = ("photoUrl", "linkedinUrl", "logoUrl", "website", "demoUrl", "deckUrl")


class FounderProfileIn(BaseModel):
    fullName: str = Field(min_length=1, max_length=120)
    photoUrl: Optional[str] = None
    role: str = Field(default="", max_length=120)
    city: str = Field(default="", max_length=120)
    linkedinUrl: Optional[str] = None
    education: str = Field(default="", max_length=600)
    experience: str = Field(default="", max_length=2000)
    previousStartups: str = Field(default="", max_length=2000)
    yearsInDomain: Optional[int] = Field(default=None, ge=0, le=60)
    commitment: Optional[Literal["full_time", "part_time", "student"]] = None
    graduationYear: Optional[int] = Field(default=None, ge=1950, le=2100)
    whyMe: str = Field(default="", max_length=1200)
    skills: list[str] = Field(default_factory=list, max_length=10)

    @field_validator("photoUrl", "linkedinUrl")
    @classmethod
    def _urls(cls, v):
        return _clean_url(v)

    @field_validator("skills")
    @classmethod
    def _skills(cls, v):
        return [s.strip()[:40] for s in v if s and s.strip()]


class ListingIn(BaseModel):
    startupId: str = Field(min_length=1, max_length=64)
    published: bool = False

    name: str = Field(min_length=1, max_length=120)
    oneLiner: str = Field(default="", max_length=600)
    logoUrl: Optional[str] = None
    website: Optional[str] = None
    sector: str = Field(default="", max_length=120)
    businessType: str = Field(default="", max_length=40)
    stage: str = Field(default="", max_length=20)
    foundedOn: Optional[str] = Field(default=None, max_length=10)      # YYYY-MM-DD
    legalStatus: str = Field(default="", max_length=40)
    dpiitRecognised: bool = False
    city: str = Field(default="", max_length=120)

    problem: str = Field(default="", max_length=1500)
    solution: str = Field(default="", max_length=1500)
    targetCustomer: str = Field(default="", max_length=600)
    whyNow: str = Field(default="", max_length=1000)

    demoUrl: Optional[str] = None
    deckUrl: Optional[str] = None
    productStatus: str = Field(default="", max_length=600)

    usersCount: Optional[int] = Field(default=None, ge=0)
    payingCustomers: Optional[int] = Field(default=None, ge=0)
    monthlyRevenueInr: Optional[float] = Field(default=None, ge=0)
    growthNote: str = Field(default="", max_length=600)

    revenueModel: str = Field(default="", max_length=600)
    pricing: str = Field(default="", max_length=600)

    teamSize: Optional[int] = Field(default=None, ge=1, le=10000)
    cofounders: str = Field(default="", max_length=1000)
    advisors: str = Field(default="", max_length=1000)

    raising: bool = False
    raiseAmountInr: Optional[float] = Field(default=None, ge=0)
    instrument: str = Field(default="", max_length=40)
    useOfFunds: str = Field(default="", max_length=1000)
    raisedSoFarInr: Optional[float] = Field(default=None, ge=0)
    currentInvestors: str = Field(default="", max_length=600)
    grants: str = Field(default="", max_length=600)
    asks: str = Field(default="", max_length=600)

    @field_validator("logoUrl", "website", "demoUrl", "deckUrl")
    @classmethod
    def _urls(cls, v):
        return _clean_url(v)

    @field_validator("foundedOn")
    @classmethod
    def _date(cls, v):
        if not v:
            return None
        if len(v) != 10 or v[4] != "-" or v[7] != "-":
            raise ValueError("Use the format YYYY-MM-DD.")
        return v


class InvestorIn(BaseModel):
    fullName: str = Field(min_length=1, max_length=120)
    firm: str = Field(default="", max_length=160)
    role: str = Field(default="", max_length=120)
    investorType: str = Field(default="", max_length=40)
    linkedinUrl: Optional[str] = None
    contactEmail: str = Field(default="", max_length=200)
    sectors: list[str] = Field(default_factory=list, max_length=20)
    stages: list[str] = Field(default_factory=list, max_length=5)
    ticketSize: str = Field(default="", max_length=120)

    @field_validator("linkedinUrl")
    @classmethod
    def _urls(cls, v):
        return _clean_url(v)


class IntroIn(BaseModel):
    startupId: str = Field(min_length=1, max_length=64)
    message: str = Field(default="", max_length=1000)
    # Who is asking. Needed the first time; after that the saved profile is used.
    fullName: str = Field(default="", max_length=120)
    firm: str = Field(default="", max_length=160)
    linkedinUrl: Optional[str] = None
    contactEmail: str = Field(default="", max_length=200)

    @field_validator("linkedinUrl")
    @classmethod
    def _urls(cls, v):
        return _clean_url(v)


# ---------------------------------------------------------------- mapping
# The API speaks camelCase, the database snake_case. One table per direction.

FOUNDER_COLS = {
    "fullName": "full_name", "photoUrl": "photo_url", "role": "role", "city": "city",
    "linkedinUrl": "linkedin_url", "education": "education", "experience": "experience",
    "previousStartups": "previous_startups", "yearsInDomain": "years_in_domain",
    "commitment": "commitment", "graduationYear": "graduation_year", "whyMe": "why_me",
    "skills": "skills",
}

LISTING_COLS = {
    "published": "published", "name": "name", "oneLiner": "one_liner", "logoUrl": "logo_url",
    "website": "website", "sector": "sector", "businessType": "business_type", "stage": "stage",
    "foundedOn": "founded_on", "legalStatus": "legal_status",
    "dpiitRecognised": "dpiit_recognised", "city": "city", "problem": "problem",
    "solution": "solution", "targetCustomer": "target_customer", "whyNow": "why_now",
    "demoUrl": "demo_url", "deckUrl": "deck_url", "productStatus": "product_status",
    "usersCount": "users_count", "payingCustomers": "paying_customers",
    "monthlyRevenueInr": "monthly_revenue_inr", "growthNote": "growth_note",
    "revenueModel": "revenue_model", "pricing": "pricing", "teamSize": "team_size",
    "cofounders": "cofounders", "advisors": "advisors", "raising": "raising",
    "raiseAmountInr": "raise_amount_inr", "instrument": "instrument",
    "useOfFunds": "use_of_funds", "raisedSoFarInr": "raised_so_far_inr",
    "currentInvestors": "current_investors", "grants": "grants", "asks": "asks",
}
# Read-only on the way out: set by the server or by Aiventra, never by the founder.
LISTING_OUT_ONLY = {
    "startupId": "startup_id", "reportId": "report_id", "publishedAt": "published_at",
    "tractionVerified": "traction_verified", "updatedAt": "updated_at",
}

INVESTOR_COLS = {
    "fullName": "full_name", "firm": "firm", "role": "role", "investorType": "investor_type",
    "linkedinUrl": "linkedin_url", "contactEmail": "contact_email", "sectors": "sectors",
    "stages": "stages", "ticketSize": "ticket_size",
}


def _to_row(data: dict, cols: dict) -> dict:
    """Empty strings become NULL so a cleared field is really cleared."""
    row: dict[str, Any] = {}
    for api, col in cols.items():
        if api not in data:
            continue
        v = data[api]
        row[col] = None if isinstance(v, str) and not v.strip() else v
    return row


def _from_row(row: Optional[dict], *maps: dict) -> Optional[dict]:
    if not row:
        return None
    out: dict[str, Any] = {}
    for m in maps:
        for api, col in m.items():
            if col in row:
                out[api] = row[col]
    return out


def founder_out(row: Optional[dict]) -> Optional[dict]:
    return _from_row(row, FOUNDER_COLS)


def listing_out(row: Optional[dict]) -> Optional[dict]:
    return _from_row(row, LISTING_COLS, LISTING_OUT_ONLY)


def investor_out(row: Optional[dict]) -> Optional[dict]:
    out = _from_row(row, INVESTOR_COLS)
    if out is not None:
        out["approved"] = bool(row.get("approved"))
    return out


def check_id(v: str) -> str:
    """Ids go into database filters; only accept a real UUID."""
    try:
        return str(uuid.UUID(str(v)))
    except (ValueError, TypeError):
        raise HTTPException(404, "Not found.")


def _in_list(ids: list[str]) -> str:
    return "in.(" + ",".join(sorted(set(i for i in ids if i))) + ")"


# ---------------------------------------------------------------- founder side

async def latest_full_report(who: Principal, startup_id: str) -> Optional[dict]:
    rows = await db.select("reports", who.token, {
        "startup_id": f"eq.{startup_id}", "kind": "eq.full",
        "select": "id,overall,headline,created_at",
        "order": "created_at.desc", "limit": "1",
    })
    return rows[0] if rows else None


async def founder_overview(who: Principal) -> dict:
    """Everything /profile needs in one call: the founder's profile, each startup
    with its listing (or defaults to start one from), and intros received."""
    profiles = await db.select("founder_profiles", who.token,
                               {"user_id": f"eq.{who.user_id}", "select": "*"})
    startups = await db.select("startups", who.token, {
        "user_id": f"eq.{who.user_id}", "archived_at": "is.null",
        "select": "id,name,updated_at", "order": "updated_at.desc"})
    ids = [s["id"] for s in startups]

    listings: dict[str, dict] = {}
    versions: dict[str, dict] = {}
    reports: dict[str, dict] = {}
    if ids:
        for row in await db.select("startup_listings", who.token,
                                   {"startup_id": _in_list(ids), "select": "*"}):
            listings[row["startup_id"]] = row
        for row in await db.select("startup_versions", who.token, {
                "startup_id": _in_list(ids), "select": "*", "order": "version_no.desc"}):
            versions.setdefault(row["startup_id"], row)
        for row in await db.select("reports", who.token, {
                "startup_id": _in_list(ids), "kind": "eq.full",
                "select": "id,startup_id,overall,headline,created_at",
                "order": "created_at.desc"}):
            reports.setdefault(row["startup_id"], row)

    out_startups = []
    for s in startups:
        v = versions.get(s["id"]) or {}
        r = reports.get(s["id"])
        out_startups.append({
            "id": s["id"],
            "name": s["name"],
            "listing": listing_out(listings.get(s["id"])),
            # What a new listing starts from: what they told the interview.
            "defaults": {
                "name": v.get("name") or s["name"],
                "oneLiner": v.get("one_liner") or "",
                "sector": v.get("industry") or "",
                "stage": v.get("stage") or "",
                "targetCustomer": v.get("target_customer") or "",
            },
            "latestReport": ({
                "id": r["id"], "overall": r.get("overall"), "headline": r.get("headline"),
                "createdAt": r.get("created_at"), "tier": tier_for(r.get("overall")),
            } if r else None),
        })

    intros = await db.select("intro_requests", who.token, {
        "founder_id": f"eq.{who.user_id}", "select": "*", "order": "created_at.desc"})
    investors: dict[str, dict] = {}
    if intros:
        for row in await db.select("investors", who.token, {
                "user_id": _in_list([i["investor_id"] for i in intros]), "select": "*"}):
            investors[row["user_id"]] = row
    names = {s["id"]: s["name"] for s in startups}

    return {
        "profile": founder_out(profiles[0] if profiles else None),
        "startups": out_startups,
        "intros": [{
            "id": i["id"], "startupId": i["startup_id"],
            "startupName": names.get(i["startup_id"], ""),
            "message": i.get("message") or "", "createdAt": i["created_at"],
            "investor": investor_out(investors.get(i["investor_id"])),
        } for i in intros],
    }


async def save_founder_profile(who: Principal, body: FounderProfileIn) -> dict:
    row = {"user_id": who.user_id, **_to_row(body.model_dump(), FOUNDER_COLS)}
    rows = await db.upsert("founder_profiles", row, who.token, on_conflict="user_id")
    return founder_out(rows[0] if rows else row) or {}


async def save_listing(who: Principal, body: ListingIn) -> dict:
    """Create or update the listing. The report it shows is always chosen here —
    the newest full report of this startup — never taken from the request."""
    body.startupId = check_id(body.startupId)
    owned = await db.select("startups", who.token, {
        "id": f"eq.{body.startupId}", "user_id": f"eq.{who.user_id}",
        "select": "id", "limit": "1"})
    if not owned:
        raise HTTPException(404, "No such startup on your account.")

    report = await latest_full_report(who, body.startupId)
    if body.published:
        if report is None:
            raise HTTPException(
                409, "Finish a full analysis of this startup before publishing it.")
        profiles = await db.select("founder_profiles", who.token, {
            "user_id": f"eq.{who.user_id}", "select": "full_name", "limit": "1"})
        if not profiles or not (profiles[0].get("full_name") or "").strip():
            raise HTTPException(409, "Fill in your founder profile before publishing.")

    row = {
        "startup_id": body.startupId, "user_id": who.user_id,
        "report_id": report["id"] if report else None,
        **_to_row(body.model_dump(), LISTING_COLS),
    }
    rows = await db.upsert("startup_listings", row, who.token, on_conflict="startup_id")
    return listing_out(rows[0] if rows else row) or {}


async def point_listing_at(who: Principal, startup_id: str, report_id: str) -> None:
    """After a re-run, investors see the newest report. A no-op when the
    startup has no listing yet."""
    await db.update("startup_listings", who.token,
                    {"startup_id": f"eq.{startup_id}"}, {"report_id": report_id})


# ---------------------------------------------------------------- investor side

async def investor_me(who: Principal) -> Optional[dict]:
    rows = await db.select("investors", who.token,
                           {"user_id": f"eq.{who.user_id}", "select": "*"})
    return investor_out(rows[0]) if rows else None


async def save_investor(who: Principal, body: InvestorIn) -> dict:
    row = {"user_id": who.user_id, **_to_row(body.model_dump(), INVESTOR_COLS)}
    if not row.get("contact_email") and who.email:
        row["contact_email"] = who.email
    rows = await db.upsert("investors", row, who.token, on_conflict="user_id")
    return investor_out(rows[0] if rows else {**row, "approved": False}) or {}


def _reader_token(who: Optional[Principal]) -> str:
    """The directory is public. A signed-out visitor reads with Supabase's anon
    key, which the database treats as the anon role: published startups only."""
    if who is not None:
        return who.token
    from .config import get_settings
    return get_settings().supabase_anon_key


def _card(listing: dict, founder: Optional[dict], report: Optional[dict]) -> dict:
    integrity = report_integrity.status((report or {}).get("body"))
    # Signed report body, not the separately editable database summary, is authoritative.
    if integrity == "verified":
        body = report["body"]
        report = {**report, "overall": body.get("overall", report.get("overall")),
                  "headline": body.get("headline") or body.get("verdict") or report.get("headline") or ""}
    elif integrity == "invalid":
        report = None
    overall = report.get("overall") if report else None
    return {
        "startupId": listing["startup_id"],
        "name": listing.get("name") or "",
        "oneLiner": listing.get("one_liner") or "",
        "logoUrl": listing.get("logo_url"),
        "sector": listing.get("sector") or "",
        "stage": listing.get("stage") or "",
        "city": listing.get("city") or "",
        "raising": bool(listing.get("raising")),
        "raiseAmountInr": listing.get("raise_amount_inr"),
        "tractionVerified": bool(listing.get("traction_verified")),
        "dpiitRecognised": bool(listing.get("dpiit_recognised")),
        "overall": float(overall) if overall is not None else None,
        "reportIntegrity": integrity,
        "tier": tier_for(overall),
        "headline": (report or {}).get("headline") or "",
        "reportDate": (report or {}).get("created_at"),
        "updatedAt": listing.get("updated_at"),
        "founder": {
            "name": (founder or {}).get("full_name") or "",
            "photoUrl": (founder or {}).get("photo_url"),
            "role": (founder or {}).get("role") or "",
            "commitment": (founder or {}).get("commitment"),
        },
    }


async def browse(who: Optional[Principal]) -> list[dict]:
    """The cards. Published listings only — the database will not return any
    other kind, whatever this query says. Open to everyone, signed in or not."""
    token = _reader_token(who)
    listings = await db.select("startup_listings", token, {
        "published": "is.true", "select": "*", "order": "updated_at.desc", "limit": "500"})
    if not listings:
        return []
    founders = {r["user_id"]: r for r in await db.select("founder_profiles", token, {
        "user_id": _in_list([l["user_id"] for l in listings]),
        "select": "user_id,full_name,photo_url,role,commitment"})}
    report_ids = [l["report_id"] for l in listings if l.get("report_id")]
    reports = {r["id"]: r for r in (await db.select("reports", token, {
        "id": _in_list(report_ids), "select": "id,overall,headline,created_at,body"})
        if report_ids else [])}
    cards = [_card(l, founders.get(l["user_id"]), reports.get(l.get("report_id") or ""))
             for l in listings]
    # Best first; a listing whose report has gone missing goes last.
    cards.sort(key=lambda c: (c["overall"] is None, -(c["overall"] or 0)))
    return cards


async def startup_detail(who: Optional[Principal], startup_id: str) -> dict:
    startup_id = check_id(startup_id)
    token = _reader_token(who)
    listings = await db.select("startup_listings", token, {
        "startup_id": f"eq.{startup_id}", "published": "is.true",
        "select": "*", "limit": "1"})
    if not listings:
        raise HTTPException(404, "This startup is not listed.")
    listing = listings[0]
    founders = await db.select("founder_profiles", token, {
        "user_id": f"eq.{listing['user_id']}", "select": "*", "limit": "1"})
    report = None
    if listing.get("report_id"):
        rows = await db.select("reports", token, {
            "id": f"eq.{listing['report_id']}", "select": "id,overall,headline,body,created_at",
            "limit": "1"})
        report = rows[0] if rows else None
    sent = await db.select("intro_requests", who.token, {
        "investor_id": f"eq.{who.user_id}", "startup_id": f"eq.{startup_id}",
        "select": "id", "limit": "1"}) if who is not None else []
    return {
        "card": _card(listing, founders[0] if founders else None, report),
        "listing": listing_out(listing),
        "founder": founder_out(founders[0] if founders else None),
        # Checked against the stored body first, then the founder-only block is
        # emptied: an investor never receives the rejection risks.
        "report": rejection.hide_from_investor((report or {}).get("body"))
        if report_integrity.status((report or {}).get("body")) != "invalid" else None,
        "introSent": bool(sent),
    }


async def request_intro(who: Principal, body: IntroIn) -> dict:
    """Needs an account, so the founder knows who is asking. The first request
    saves the investor's name and contact; later ones reuse them."""
    body.startupId = check_id(body.startupId)
    me = await investor_me(who)
    if body.fullName.strip():
        me = await save_investor(who, InvestorIn(
            fullName=body.fullName.strip(), firm=body.firm, linkedinUrl=body.linkedinUrl,
            contactEmail=body.contactEmail or (me or {}).get("contactEmail") or ""))
    if me is None:
        raise HTTPException(422, "Add your name so the founder knows who is asking.")
    listings = await db.select("startup_listings", who.token, {
        "startup_id": f"eq.{body.startupId}", "published": "is.true",
        "select": "startup_id,user_id", "limit": "1"})
    if not listings:
        raise HTTPException(404, "This startup is not listed.")
    already = await db.select("intro_requests", who.token, {
        "investor_id": f"eq.{who.user_id}", "startup_id": f"eq.{body.startupId}",
        "select": "id", "limit": "1"})
    if already:
        return {"id": already[0]["id"], "alreadySent": True}
    rows = await db.insert("intro_requests", {
        "investor_id": who.user_id, "startup_id": body.startupId,
        "founder_id": listings[0]["user_id"], "message": body.message.strip() or None,
    }, who.token)
    return {"id": rows[0]["id"] if rows else None, "alreadySent": False}
