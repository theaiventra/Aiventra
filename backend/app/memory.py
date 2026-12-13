"""
Memory across sessions.

What the founder gets: the platform remembers their previous versions, their
pivots and why, every earlier report, what they knew and did not know in each
area, what they committed to doing, and what they learned from their own
customers.

What this module is careful about:

  - **No raw transcripts.** Each answer is reduced to the short extracted fact
    already produced during the interview. Founders hand over confidential
    pre-launch strategy; what is never stored cannot leak.
  - **Never fatal.** A storage failure must never cost a founder the report they
    just sat through 30 questions for. Every save is wrapped and logged, and the
    report is returned regardless.
  - **The database enforces access, not this file.** Every call carries the
    user's own JWT, so Row Level Security applies even if a filter here is
    wrong.
"""
import logging
from datetime import date, datetime, timezone
from typing import Any, Optional

from . import db
from .auth import Principal
from .models import AreaState, Report, StartupProfile, QuickReport

log = logging.getLogger("aiventra.memory")

# Fields whose change counts as a real version, not a typo fix.
VERSIONED = ("name", "one_liner", "industry", "stage", "target_customer")
# A change to any of these is a pivot rather than a refinement: the business is
# now pointed somewhere else.
PIVOTAL = {"one_liner", "target_customer"}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _profile_row(p: StartupProfile) -> dict:
    return {
        "name": p.name,
        "one_liner": p.oneLiner,
        "industry": p.industry or None,
        "stage": p.stage,
        "target_customer": p.targetCustomer or None,
    }


# ---------------------------------------------------------------- startups

async def ensure_startup(who: Principal, profile: StartupProfile,
                         startup_id: Optional[str] = None) -> Optional[dict]:
    """Find or create the startup, and record a new version if it has moved on.

    Returns {"startup": {...}, "version": {...}} or None if storage is off.
    """
    if not db.configured():
        return None

    rows: list[dict] = []
    if startup_id:
        rows = await db.select("startups", who.token,
                               {"id": f"eq.{startup_id}", "user_id": f"eq.{who.user_id}", "select": "*", "limit": "1"})
    if not rows:
        rows = await db.select("startups", who.token, {
            "user_id": f"eq.{who.user_id}", "name": f"eq.{profile.name}",
            "select": "*", "limit": "1",
        })

    if rows:
        startup = rows[0]
    else:
        created = await db.insert("startups", {
            "user_id": who.user_id, "name": profile.name,
        }, who.token)
        if not created:
            return None
        startup = created[0]

    version = await _record_version(who, startup, profile)
    return {"startup": startup, "version": version}


async def _record_version(who: Principal, startup: dict,
                          profile: StartupProfile) -> Optional[dict]:
    """A snapshot, but only when something that matters has changed."""
    previous = await db.select("startup_versions", who.token, {
        "startup_id": f"eq.{startup['id']}", "select": "*",
        "order": "version_no.desc", "limit": "1",
    })
    incoming = _profile_row(profile)

    if previous:
        last = previous[0]
        changed = [f for f in VERSIONED if (last.get(f) or "") != (incoming.get(f) or "")]
        if not changed:
            return last          # nothing to record
        kind = "pivot" if PIVOTAL & set(changed) else (
            "rename" if changed == ["name"] else "refinement")
        version_no = int(last.get("version_no", 1)) + 1
    else:
        changed, kind, version_no = list(incoming.keys()), "initial", 1

    row = {
        "startup_id": startup["id"], "user_id": who.user_id,
        "version_no": version_no, "change_kind": kind,
        "changed_fields": changed, **incoming,
    }
    made = await db.insert("startup_versions", row, who.token)
    return made[0] if made else None


async def set_deadline(who: Principal, startup_id: str,
                       preparing_for: str, deadline_on: Optional[str]) -> None:
    """The outcome hook. Cheap now; founders forget it later."""
    patch: dict[str, Any] = {"preparing_for": preparing_for[:200] or None}
    if deadline_on:
        patch["deadline_on"] = deadline_on
    await db.update("startups", who.token, {"id": f"eq.{startup_id}"}, patch)


# ---------------------------------------------------------------- sessions

async def start_session(who: Principal, startup_id: str, version_id: Optional[str],
                        depth: str, archetype: str,
                        trigger: Optional[str] = None) -> Optional[str]:
    rows = await db.insert("sessions", {
        "startup_id": startup_id, "user_id": who.user_id, "version_id": version_id,
        "depth": depth, "archetype": archetype, "trigger": trigger,
    }, who.token)
    return rows[0]["id"] if rows else None


async def finish_session(who: Principal, session_id: str, questions_asked: int,
                         finished_early: bool = False,
                         abandoned_at: Optional[int] = None) -> None:
    patch: dict[str, Any] = {
        "questions_asked": questions_asked,
        "finished_early": finished_early,
    }
    if abandoned_at is None:
        patch["completed_at"] = _now()
    else:
        patch["abandoned_at_question"] = abandoned_at
    await db.update("sessions", who.token, {"id": f"eq.{session_id}"}, patch)


# ---------------------------------------------------------------- the memory

async def save_facts(who: Principal, session_id: str, startup_id: str,
                     checklist: list[AreaState]) -> int:
    """One row per area: what we learned, and whether they knew it.

    This is the memory. Note what is absent — the founder's actual words. Only
    the short fact the interview already extracted is kept.
    """
    rows = [{
        "session_id": session_id, "startup_id": startup_id, "user_id": who.user_id,
        "area": c.area.value,
        "verdict": c.verdict.value if c.verdict else None,
        "fact": (c.known or "")[:400] or None,
        "probe_count": c.probeCount,
        "volunteered": bool(c.volunteered),
        "is_unknown": c.verdict is not None and c.verdict.value == "conceded",
    } for c in checklist]
    written = await db.insert("area_facts", rows, who.token)
    return len(written)


async def save_report(who: Principal, startup_id: str, session_id: Optional[str],
                      report: Report | QuickReport, kind: str) -> Optional[str]:
    body = report.model_dump(mode="json")
    rows = await db.insert("reports", {
        "startup_id": startup_id, "user_id": who.user_id, "session_id": session_id,
        "kind": kind, "overall": report.overall,
        "headline": getattr(report, "headline", None) or getattr(report, "verdict", "") or None,
        "body": body,
    }, who.token)
    if not rows:
        return None
    report_id = rows[0]["id"]

    scores = getattr(report, "scores", None) or []
    if scores:
        await db.insert("report_scores", [{
            "report_id": report_id, "startup_id": startup_id, "user_id": who.user_id,
            "category": s.key, "score": s.score,
            "band": getattr(s, "band", "") or None,
            "confidence": getattr(s, "confidence", None),
        } for s in scores], who.token)

    await _save_commitments(who, startup_id, report_id, report)
    await _save_competitors(who, startup_id, report_id, report)
    await _save_screening(who, startup_id, report_id, report)
    return report_id


async def _save_screening(who: Principal, startup_id: str, report_id: str,
                          report: Any) -> None:
    """One row per checklist question: the answer and the points, so a trend is a
    query rather than a JSON parse.

    Two things are deliberate. The founder's quoted words are NOT written here;
    they stay inside the report body, which the founder owns. And this can never
    fail the save: the report row is already written, and the table is missing on
    any database where migration 005 has not been run yet.
    """
    screening = getattr(report, "screening", None)
    if screening is None or not screening.available:
        return
    try:
        await db.insert("screening_answers", [{
            "report_id": report_id, "startup_id": startup_id, "user_id": who.user_id,
            "checklist_version": screening.version,
            "item_id": i.id, "area": i.area, "answer": i.answer,
            "weight": i.weight, "points": i.points,
        } for i in screening.items], who.token)
    except Exception as e:
        log.warning("could not save the screening answers: %s", e)


async def _save_commitments(who: Principal, startup_id: str, report_id: str,
                            report: Any) -> None:
    """The report's next steps, so the next session can ask whether they happened."""
    steps: list[str] = []
    exec_block = getattr(report, "executive", None)
    if exec_block is not None:
        steps.extend(getattr(exec_block, "nextSteps", []) or [])
    single = getattr(report, "nextStep", "")
    if single:
        steps.append(single)
    steps = [s.strip() for s in steps if s and s.strip()][:6]
    if not steps:
        return
    await db.insert("commitments", [{
        "report_id": report_id, "startup_id": startup_id, "user_id": who.user_id,
        "text": s[:400], "asked_at": _now(),
    } for s in steps], who.token)


async def _save_competitors(who: Principal, startup_id: str, report_id: str,
                            report: Any) -> None:
    """So a later session can say a new competitor has appeared."""
    found = getattr(report, "competitors", None) or []
    if not found:
        return
    existing = {r["name"].lower(): r for r in await db.select(
        "competitors_seen", who.token,
        {"startup_id": f"eq.{startup_id}", "select": "id,name"})}
    fresh = [{
        "startup_id": startup_id, "user_id": who.user_id,
        "name": c.name[:120], "kind": c.type,
        "url": (c.sources[0].url if getattr(c, "sources", None) else None),
        "first_seen_report_id": report_id, "last_seen_report_id": report_id,
    } for c in found if c.name.lower() not in existing]
    if fresh:
        await db.insert("competitors_seen", fresh, who.token)


# ---------------------------------------------------------------- reading back

async def recall(who: Principal, startup_id: str) -> dict:
    """Everything the platform remembers about one startup.

    Shaped for the opening of a returning founder's next session: what they said
    last time, what they did not know, and what they said they would do.
    """
    versions = await db.select("startup_versions", who.token, {
        "startup_id": f"eq.{startup_id}", "select": "*", "order": "version_no.desc"})
    sessions = await db.select("sessions", who.token, {
        "startup_id": f"eq.{startup_id}", "select": "*", "order": "started_at.desc"})
    reports = await db.select("reports", who.token, {
        "startup_id": f"eq.{startup_id}",
        "select": "id,kind,overall,headline,created_at", "order": "created_at.desc"})
    scores = await db.select("report_scores", who.token, {
        "startup_id": f"eq.{startup_id}", "select": "*", "order": "created_at.asc"})
    open_commitments = await db.select("commitments", who.token, {
        "startup_id": f"eq.{startup_id}", "status": "eq.open",
        "select": "*", "order": "created_at.desc"})
    evidence = await db.select("customer_evidence", who.token, {
        "startup_id": f"eq.{startup_id}", "select": "*", "order": "collected_at.desc"})
    latest = sessions[0]["id"] if sessions else None
    facts = await db.select("area_facts", who.token, {
        "session_id": f"eq.{latest}", "select": "*"}) if latest else []

    return {
        "versions": versions,
        "sessions": sessions,
        "reports": reports,
        "scores": scores,
        "openCommitments": open_commitments,
        "customerEvidence": evidence,
        "lastKnownFacts": facts,
        "sessionCount": len(sessions),
        "unknownCount": sum(1 for f in facts if f.get("is_unknown")),
        "pivots": [v for v in versions if v.get("change_kind") == "pivot"],
    }


def as_briefing(memory: dict) -> str:
    """The memory, rendered for the questioner so a returning founder is not
    asked everything from scratch. Plain text, short on purpose."""
    if not memory or not memory.get("sessionCount"):
        return ""
    out: list[str] = []
    facts = [f for f in memory.get("lastKnownFacts", []) if f.get("fact")]
    if facts:
        out.append("WHAT THEY TOLD US LAST TIME:")
        out += [f"- {f['area']}: {f['fact']}" for f in facts[:15]]
    unknown = [f["area"] for f in memory.get("lastKnownFacts", []) if f.get("is_unknown")]
    if unknown:
        out.append("THEY DID NOT KNOW THESE LAST TIME: " + ", ".join(unknown))
    commitments = [c["text"] for c in memory.get("openCommitments", [])][:4]
    if commitments:
        out.append("THEY SAID THEY WOULD:")
        out += [f"- {c}" for c in commitments]
    pivots = memory.get("pivots", [])
    if pivots:
        out.append(f"THEY HAVE PIVOTED {len(pivots)} time(s). Most recent reason: "
                   f"{pivots[0].get('pivot_reason') or 'not given'}")
    return "\n".join(out)


# ---------------------------------------------------------------- coming back

def seed_checklist(checklist: list[AreaState], recalled: dict) -> list[AreaState]:
    """Pre-fill what we know, WITHOUT marking anything answered.

    The distinction matters. Setting `known` makes the next question build on what
    they told us last time — "you said final-year students; is that still who you
    are building for?" Setting a verdict would skip the area entirely, and a
    startup three months on is exactly the case where the old answer may be wrong.
    So we remember, and then we check.
    """
    facts = {f["area"]: (f.get("fact") or "") for f in recalled.get("lastKnownFacts", [])}
    out: list[AreaState] = []
    for c in checklist:
        fact = facts.get(c.area.value, "")
        out.append(c.model_copy(update={"known": f"last time: {fact}"[:200]})
                   if fact else c.model_copy())
    return out


def welcome_back(recalled: dict) -> str:
    """One short paragraph, shown before the first question.

    Written for the founder, not for the model — as_briefing() is the machine
    version. This is what makes the memory visible, and a memory nobody can see
    is indistinguishable from no memory at all.
    """
    sessions = recalled.get("sessionCount", 0)
    if not sessions:
        return ""

    bits: list[str] = []
    bits.append(f"We have spoken {sessions} time{'s' if sessions != 1 else ''} before.")

    pivots = recalled.get("pivots") or []
    if pivots:
        why = (pivots[0].get("pivot_reason") or "").strip()
        bits.append(
            f"You have changed direction {len(pivots)} time{'s' if len(pivots) != 1 else ''}"
            + (f", last because {why.rstrip('.')}." if why else ".")
        )

    unknown = [f["area"].replace("_", " ") for f in recalled.get("lastKnownFacts", [])
               if f.get("is_unknown")]
    if unknown:
        bits.append("Last time you had not looked into " + ", ".join(unknown[:3]) + ".")

    reports = recalled.get("reports") or []
    if len(reports) >= 2:
        latest, previous = reports[0].get("overall"), reports[1].get("overall")
        if latest is not None and previous is not None:
            direction = "up from" if latest > previous else (
                "down from" if latest < previous else "the same as")
            bits.append(f"Your last score was {latest}, {direction} {previous}.")

    bits.append("I will ask what has changed rather than starting over.")
    return " ".join(bits)
