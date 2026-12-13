import hmac
import logging
import os
import time
from collections import defaultdict, deque

from datetime import datetime, timezone
from typing import Literal, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from pydantic import BaseModel, Field
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response

from . import (analyst, db, engine, evaluator, explain, glossary, investor, marketplace, memory,
               pdf, pitch, proofcheck, questioner)
from .config import get_settings
from .auth import Principal, optional_user, require_user
from . import model_client
from .model_client import AllModelsFailed, NoAPIKey
from .models import (
    AREA_HINTS, AREA_LABELS, ARCHETYPES, InvestorRequest, Message, PitchDebrief, QuickReport,
    PitchDebriefRequest, PitchTurnRequest, PitchTurnResponse, Report,
    AreaState, Archetype, Depth, ProbeArea, ReportRequest, StartRequest, StartResponse,
    OpenCommitment, StartupProfile, Turn, TurnRequest, TurnResponse,
    Verdict,
)

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("aiventra")
# httpx logs every request URL at INFO. Request lines add nothing the app's own
# warnings do not, and a URL is exactly where a credential leaks if any provider
# ever needs one in the query string again.
logging.getLogger("httpx").setLevel(logging.WARNING)

settings = get_settings()
app = FastAPI(title="Aiventra API", version="0.1.0")

_cors: dict = {
    "allow_origins": settings.allowed_origins,
    "allow_credentials": False,
    "allow_methods": ["GET", "POST", "PATCH", "OPTIONS"],
    # Authorization: a signed-in browser sends its Supabase token, and a preflight
    # that refuses the header blocks every request it is on.
    # X-Aiventra-*: the model chosen in Settings -> AI model (see model_choice).
    "allow_headers": ["Content-Type", "Authorization", "X-Aiventra-Passcode",
                      "X-Aiventra-Model", "X-Aiventra-Model-Effort",
                      "X-Aiventra-Checker", "X-Aiventra-Checker-Effort"],
}
if settings.allowed_origin_regex:
    _cors["allow_origin_regex"] = settings.allowed_origin_regex

log.info("CORS origins=%s regex=%r", settings.allowed_origins, settings.allowed_origin_regex)

_HITS: dict[tuple[str, str], deque] = defaultdict(deque)
_LIMIT, _WINDOW = 60, 60.0
_REPORT_LIMIT = 8
_MAX_BUCKETS = 20_000
_LAST_SWEEP = 0.0
_REPORT_PATHS = {"/api/report", "/api/report/quick", "/api/report/pdf"}


@app.middleware("http")
async def rate_limit(request: Request, call_next):
    # Engineering rule 2: NEVER rate-limit CORS preflight. An OPTIONS returning
    # 429 takes the whole site down with an opaque "couldn't reach the server".
    if request.method == "OPTIONS":
        return await call_next(request)

    global _LAST_SWEEP
    ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    # Expire idle IP buckets globally. Otherwise one request per IP grows the
    # process for its entire lifetime, even after those requests have expired.
    if _LAST_SWEEP == 0.0 or now - _LAST_SWEEP >= _WINDOW or len(_HITS) >= _MAX_BUCKETS:
        for key, bucket in list(_HITS.items()):
            if not bucket or now - bucket[-1] >= _WINDOW:
                _HITS.pop(key, None)
        _LAST_SWEEP = now

    keys = [((ip, "all"), _LIMIT)]
    if request.method == "POST" and request.url.path in _REPORT_PATHS:
        keys.append(((ip, "report"), _REPORT_LIMIT))
    buckets = []
    for key, limit in keys:
        if key not in _HITS and len(_HITS) >= _MAX_BUCKETS:
            return JSONResponse({"detail": "The server is busy. Please retry shortly."},
                                status_code=429, headers={"Retry-After": "60"})
        hits = _HITS[key]
        while hits and now - hits[0] >= _WINDOW:
            hits.popleft()
        if len(hits) >= limit:
            retry = max(1, int(_WINDOW - (now - hits[0])) + 1)
            return JSONResponse({"detail": "Too many requests. Please retry shortly."},
                                status_code=429, headers={"Retry-After": str(retry)})
        buckets.append(hits)
    for bucket in buckets:
        bucket.append(now)
    return await call_next(request)


# CORS must wrap the limiter too, including its early 429 responses.
app.add_middleware(CORSMiddleware, **_cors)


@app.exception_handler(NoAPIKey)
async def _no_key(_: Request, exc: NoAPIKey):
    return JSONResponse({"detail": str(exc)}, status_code=503)


@app.exception_handler(AllModelsFailed)
async def _all_failed(_: Request, exc: AllModelsFailed):
    log.error("all models failed: %s", exc)
    return JSONResponse(
        {"detail": "Every model in the chain failed. Check your keys and MODEL_CHAIN."},
        status_code=502,
    )


# ------------------------------------------------------------- model choice
# Settings -> AI model lets a browser choose the Claude model and effort for its
# own requests. It sends the choice as headers; the passcode set on the server
# decides whether the choice is honoured. The keys map to a fixed list
# (model_client.MODEL_OPTIONS), so no request can name an arbitrary model.


def _picker_mode() -> str:
    if settings.model_picker_open:
        return "open"
    return "passcode" if settings.model_picker_passcode else "off"


def _unlocked(passcode: str) -> bool:
    mode = _picker_mode()
    if mode == "open":
        return True
    if mode == "passcode" and passcode:
        # Constant time, so the passcode cannot be guessed a character at a time.
        return hmac.compare_digest(passcode.encode(), settings.model_picker_passcode.encode())
    return False


_CHOICE_HEADERS = ("model", "model-effort", "checker", "checker-effort")


async def model_choice(request: Request) -> None:
    """Apply the browser's model choice to every model call in this request.

    Async on purpose: an async dependency runs in the endpoint's own task, so the
    choice it sets is the one the endpoint's model calls read. Set on every
    request, to the default when nothing was chosen, so nothing can carry over.
    """
    h = request.headers
    picks = {k: h.get(f"x-aiventra-{k}", "").strip().lower()[:20] for k in _CHOICE_HEADERS}
    if not any(picks.values()):
        model_client.use_choice(model_client.Choice())
        return
    if not _unlocked(h.get("x-aiventra-passcode", "")):
        if _picker_mode() == "off":
            raise HTTPException(403, "Choosing the AI model is turned off on this server. "
                                     "Reset it in Settings → AI model.")
        raise HTTPException(403, "The AI model passcode is missing or wrong. "
                                 "Fix it in Settings → AI model.")
    for k in ("model", "checker"):
        if picks[k] and picks[k] not in model_client.MODEL_OPTIONS:
            raise HTTPException(422, f"Unknown model “{picks[k]}”.")
    for k in ("model-effort", "checker-effort"):
        if picks[k] and picks[k] not in model_client.EFFORTS:
            raise HTTPException(422, f"Unknown effort “{picks[k]}”.")
    model_client.use_choice(model_client.Choice(
        main=picks["model"] or None, main_effort=picks["model-effort"] or None,
        checker=picks["checker"] or None, checker_effort=picks["checker-effort"] or None,
    ))


CHOOSABLE = [Depends(model_choice)]


@app.get("/api/models")
async def models(x_aiventra_passcode: str = Header("", max_length=200)):
    """What Settings -> AI model can offer, and whether this browser may choose."""
    return {
        "mode": _picker_mode(),
        "unlocked": _unlocked(x_aiventra_passcode),
        "models": [{"key": k, "label": v["label"], "note": v["note"]}
                   for k, v in model_client.MODEL_OPTIONS.items()],
        "efforts": list(model_client.EFFORTS),
        "defaults": {
            "model": model_client.label_for(settings.model_chain[0]) if settings.model_chain else "",
            "checker": (model_client.label_for(settings.evaluator_chain[0])
                        if settings.evaluator_chain else ""),
            "effort": model_client.ANTHROPIC_EFFORT,
        },
    }


@app.get("/api/glossary")
async def get_glossary():
    """Every business term the product uses, in plain English. Powers the help panel."""
    return {"terms": glossary.all_terms()}


def _has_crypto() -> bool:
    try:
        from jwt.algorithms import has_crypto
        return bool(has_crypto)
    except Exception:
        return False


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "keys": {"anthropic": bool(settings.anthropic_key), "gemini": bool(settings.gemini_key)},
        # surfaced so a CORS problem can be diagnosed from the browser rather than the logs
        "cors": {
            "origins": settings.allowed_origins,
            "regex": settings.allowed_origin_regex or None,
        },
        # Model NAMES only, never keys. A dead model name here meant every
        # question and report ran on fallback text for weeks while /health said ok.
        "chains": {"main": settings.model_chain, "evaluator": settings.evaluator_chain},
        # off | passcode | open. Never the passcode itself.
        "modelPicker": _picker_mode(),
        # Can this server check sign-ins? Reason codes only. "es256": false means
        # the cryptography package is missing and every signed-in call fails.
        "auth": {"supabase": bool(settings.supabase_url),
                 "es256": _has_crypto(), "hs256": bool(settings.supabase_jwt_secret)},
        # Which commit is actually running. "Pushed" is not "deployed": a failed
        # Render build keeps serving the old code with no sign of it here.
        "commit": os.getenv("RENDER_GIT_COMMIT", "")[:7] or None,
        # Is the automatic check of revenue PDFs on? True/false only, never the
        # secret. Both must be true, and migration 006 must have been run.
        "proofCheck": {"secret": bool(settings.proof_check_secret),
                       "pdfReader": proofcheck.HAVE_PYPDF},
        # Reason codes for the last few model failures, newest last. No keys, no
        # founder text — see model_client._note.
        "recentModelFailures": list(model_client.RECENT_FAILURES)[-8:],
    }


@app.post("/api/interview/start", response_model=StartResponse, dependencies=CHOOSABLE)
async def start(req: StartRequest, who: Optional[Principal] = Depends(optional_user)):
    checklist = engine.fresh_checklist(req.depth)

    # A returning founder should not be asked everything from a blank sheet. Load
    # what we remember, seed it into the checklist as context (never as an answer
    # — see memory.seed_checklist), and tell them plainly what we recall.
    #
    # Guarded: a founder signing in should never be blocked from starting an
    # interview because the memory lookup failed.
    recalled: dict = {}
    if who is not None and req.startupId and db.configured():
        try:
            recalled = await memory.recall(who, req.startupId)
            checklist = memory.seed_checklist(checklist, recalled)
        except Exception as e:
            log.warning("could not recall memory for %s: %s", req.startupId, e)
            recalled = {}

    remembered = memory.as_briefing(recalled) if recalled else ""
    welcome = memory.welcome_back(recalled) if recalled else ""
    move = engine.decide_next(
        checklist, req.archetype, 0, engine.max_turns_for(req.depth), depth=req.depth
    )
    if move.action == "end" or move.area is None:
        raise HTTPException(500, "No opening area could be selected.")
    # Seed from what onboarding already told us, so the opening question builds on
    # their description rather than asking them to repeat it.
    if req.profile.targetCustomer:
        checklist = engine.record_known(
            checklist, ProbeArea.CUSTOMER_SPECIFICITY,
            f"they said: {req.profile.targetCustomer}",
        )
    ask = await questioner.ask(
        req.profile, req.archetype, move.area, False, [],
        known=engine.known_for(checklist, move.area),
        established=engine.established(checklist),
        remembered=remembered,
    )
    return StartResponse(
        reply=Message(id="m0", role="ai", text=ask.question, area=move.area,
                      hint=ask.hint or AREA_HINTS.get(move.area), options=ask.options,
                      multiSelect=ask.multi,
                      terms=glossary.terms_for(move.area)),
        checklist=checklist,
        remembered=welcome,
        sessionCount=int(recalled.get("sessionCount", 0) or 0),
        openCommitments=[
            OpenCommitment(id=str(c["id"]), text=str(c.get("text", ""))[:400])
            for c in (recalled.get("openCommitments") or [])[:5] if c.get("id")
        ],
    )


@app.post("/api/interview/turn", response_model=TurnResponse, dependencies=CHOOSABLE)
async def turn(req: TurnRequest):
    if len(req.answer) > settings.MAX_ANSWER_CHARS:
        raise HTTPException(413, "That answer is too long.")
    if len(req.transcript) > settings.MAX_TRANSCRIPT_TURNS:
        raise HTTPException(413, "This interview has run too long.")
    if req.archetype not in ARCHETYPES:
        raise HTTPException(422, "Unknown archetype.")
    if not req.transcript:
        raise HTTPException(422, "Transcript is empty — call /api/interview/start first.")

    current = req.transcript[-1]
    area = current.area
    if area is None:
        raise HTTPException(422, "The last transcript turn has no probe area.")

    result = await evaluator.evaluate(current.question, req.answer, area)

    # They asked us something instead of answering. Reply, put the question back,
    # and change nothing else: no verdict, no probe count, no transcript entry.
    # A request for help is not an answer and must never be quotable in the report.
    if result.isQuestion and req.helpCount < explain.MAX_HELP:
        text = await explain.answer(req.profile, area, current.question, req.answer)
        return TurnResponse(
            reply=Message(
                id=f"h{len(req.transcript)}-{req.helpCount}", role="ai", text=text,
                area=area, isHelp=True,
                hint=AREA_HINTS.get(area), terms=glossary.terms_for(area),
            ),
            checklist=req.checklist, done=False, turnNumber=len(req.transcript),
        )

    checklist = engine.record_answer(
        req.checklist, area, result.verdict, missing=result.missing, quote=result.quote
    )
    # Keep what they actually said, and credit any other area they covered along
    # the way, so we never ask for something they have already volunteered.
    checklist = engine.record_known(checklist, area, result.facts)
    if result.alsoCovered:
        checklist = engine.record_volunteered(checklist, result.alsoCovered, result.facts)
    turn_number = len(req.transcript)
    # A tapped answer to a question we already followed up on: the options are
    # all they have for this area right now. Asking a third time is a loop, not
    # diligence, so leave the area as it is and move on. A typed answer keeps the
    # normal follow-up budget.
    asked_before = any(t.area is area for t in req.transcript[:-1])
    stay = None if (req.tapped and asked_before) else area
    move = engine.decide_next(
        checklist, req.archetype, turn_number, engine.max_turns_for(req.depth),
        current_area=stay, depth=req.depth,
    )

    if move.action == "end" or move.area is None:
        return TurnResponse(
            reply=Message(
                id=f"m{turn_number}", role="ai",
                text="That is everything I need. Generating your analysis now.",
                verdict=result.verdict, missing=result.missing or None,
            ),
            checklist=checklist, done=True, turnNumber=turn_number, canFinish=True,
        )

    is_gap_fill = move.action == "fill_gap"
    is_deepen = move.action == "deepen"
    # A deepening question is a new question on a known topic, not a challenge —
    # it must not carry the "Following up" styling that implies a poor answer.
    is_follow_up = move.action in ("follow_up", "fill_gap")
    transcript = list(req.transcript)
    transcript[-1] = current.model_copy(update={"answer": req.answer, "verdict": result.verdict})

    ask = await questioner.ask(
        req.profile, req.archetype, move.area, is_follow_up, transcript,
        suggested_followup="" if is_deepen else result.followup, missing=result.missing,
        unclear=result.verdict is Verdict.UNCLEAR,
        gap_fill=is_gap_fill,
        deepen=is_deepen,
        known=engine.known_for(checklist, move.area),
        established=engine.established(checklist),
        remembered=req.remembered,
    )

    return TurnResponse(
        reply=Message(
            id=f"m{turn_number}", role="ai", text=ask.question, area=move.area,
            isFollowUp=is_follow_up, verdict=result.verdict, missing=result.missing or None,
            hint=ask.hint or AREA_HINTS.get(move.area), options=ask.options,
            multiSelect=ask.multi,
            terms=glossary.terms_for(move.area),
            isGapFill=is_gap_fill,
        ),
        checklist=checklist, done=False, turnNumber=turn_number,
        canFinish=engine.is_sufficient(checklist),
    )


def _validate_report_transcript(req: ReportRequest) -> None:
    if not req.transcript or not any(t.answer and t.answer.strip() for t in req.transcript):
        raise HTTPException(422, "Cannot build a report without an answered interview question.")
    if len(req.transcript) > settings.MAX_TRANSCRIPT_TURNS:
        raise HTTPException(413, "This interview has run too long.")
    if any(len(t.answer or "") > settings.MAX_ANSWER_CHARS or
           len(t.question) > settings.MAX_ANSWER_CHARS for t in req.transcript):
        raise HTTPException(413, "An interview question or answer is too long.")


@app.post("/api/report", response_model=Report, dependencies=CHOOSABLE)
async def report(req: ReportRequest):
    _validate_report_transcript(req)
    from . import report_integrity
    try:
        return report_integrity.sign(await analyst.build_report(req.profile, req.transcript, req.checklist))
    except analyst.ScoreUnavailable as e:
        raise HTTPException(503, "Scoring is temporarily unavailable. Your interview is retained; retry the analysis.") from e


@app.post("/api/report/quick", response_model=QuickReport, dependencies=CHOOSABLE)
async def report_quick(req: ReportRequest):
    _validate_report_transcript(req)
    from . import report_integrity
    try:
        return report_integrity.sign(await analyst.build_quick_report(req.profile, req.transcript))
    except analyst.ScoreUnavailable as e:
        raise HTTPException(503, "Scoring is temporarily unavailable. Your interview is retained; retry the analysis.") from e


@app.post("/api/investor", dependencies=CHOOSABLE)
async def investor_turn(req: InvestorRequest):
    text = await investor.challenge(req.profile, req.report, req.history)
    return {"reply": Message(id=f"inv{len(req.history)}", role="ai", text=text)}


@app.post("/api/report/pdf")
async def report_pdf(report_body: Report):
    # Rule 1: the data comes from the request body. Nothing is read from disk,
    # so there is no shared per-user state to leak to another caller.
    try:
        data = pdf.render(report_body)
    except Exception as e:
        log.exception("pdf render failed")
        raise HTTPException(500, "PDF rendering failed. Please try again.") from e
    name = "".join(c for c in report_body.profile.name if c.isalnum() or c in "-_") or "report"
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{name}-readiness-report.pdf"'},
    )


@app.post("/api/pitch/turn", response_model=PitchTurnResponse, dependencies=CHOOSABLE)
async def pitch_turn(req: PitchTurnRequest):
    if len(req.history) > 60:
        raise HTTPException(413, "This pitch has run too long.")
    text, phase, asked = await pitch.turn(
        req.profile, req.report, req.history, req.phase, req.asked
    )
    if phase == "done" or not text:
        return PitchTurnResponse(
            reply=Message(id=f"p{len(req.history)}", role="ai",
                          text="That's all I need. Thanks for coming in."),
            phase="done", asked=asked, done=True,
        )
    weakest = sorted(req.report.scores, key=lambda s: s.score)[0].label if req.report.scores else ""
    return PitchTurnResponse(
        reply=Message(id=f"p{len(req.history)}", role="ai", text=text),
        phase=phase, asked=asked, done=False, targetArea=weakest,
    )


@app.post("/api/pitch/debrief", response_model=PitchDebrief, dependencies=CHOOSABLE)
async def pitch_debrief(req: PitchDebriefRequest):
    if not req.history:
        raise HTTPException(422, "Cannot debrief an empty meeting.")
    return await pitch.debrief(req.profile, req.report, req.history)


# ---------------------------------------------------------------- memory
# The interview stays usable signed out: the aha moment has to land before the
# signup wall, or nobody reaches it. These endpoints are what an account adds.


@app.get("/api/me")
async def me(who: Principal = Depends(require_user)):
    """Confirms the token is good and tells the client what storage is available."""
    return {"userId": who.user_id, "email": who.email, "storage": db.configured()}


@app.get("/api/startups")
async def list_startups(who: Principal = Depends(require_user)):
    if not db.configured():
        return {"startups": []}
    rows = await db.select("startups", who.token, {
        "user_id": f"eq.{who.user_id}", "select": "*",
        "archived_at": "is.null", "order": "updated_at.desc",
    })
    return {"startups": rows}


@app.get("/api/memory/{startup_id}")
async def get_memory(startup_id: str, who: Principal = Depends(require_user)):
    """Everything the platform remembers about one startup."""
    if not db.configured():
        raise HTTPException(503, "Saving is not configured on this server.")
    return await memory.recall(who, startup_id)


async def _saved_report_row(report_id: str, who: Principal):
    """Recover a report belonging to the caller, including its saved location."""
    if not db.configured():
        raise HTTPException(503, "Saving is not configured on this server.")
    if not report_id or len(report_id) > 128:
        raise HTTPException(404, "Report not found.")
    try:
        rows = await db.select("reports", who.token, {
            "user_id": f"eq.{who.user_id}", "body->>id": f"eq.{report_id}",
            "select": "id,startup_id,body,user_id", "order": "created_at.desc", "limit": "1",
        })
    except Exception as e:
        log.warning("saved report retrieval failed")
        raise HTTPException(502, "Could not retrieve your saved report. Try again.") from e
    if not rows or rows[0].get("user_id") != who.user_id or not isinstance(rows[0].get("body"), dict):
        raise HTTPException(404, "Report not found.")
    body = rows[0]["body"]
    if body.get("id") != report_id:
        raise HTTPException(404, "Report not found.")
    from . import report_integrity
    if report_integrity.status(body) == "invalid":
        raise HTTPException(409, "This report failed its integrity check.")
    return rows[0]


@app.get("/api/reports/{report_id}")
async def get_saved_report(report_id: str, who: Principal = Depends(require_user)):
    return (await _saved_report_row(report_id, who))["body"]


@app.get("/api/reports/{report_id}/location")
async def get_saved_report_location(report_id: str, who: Principal = Depends(require_user)):
    row = await _saved_report_row(report_id, who)
    if not row.get("id") or not row.get("startup_id"):
        raise HTTPException(404, "Saved report location not found.")
    return {"reportId": row["id"], "startupId": row["startup_id"]}


class SaveRunRequest(BaseModel):
    """One completed run, saved in a single call.

    Deliberately one call rather than several: the client has just finished a
    long interview, and a half-written run is worse than none.
    """
    profile: StartupProfile
    checklist: list[AreaState] = []
    depth: Depth = "full"
    archetype: Archetype = "seed_vc"
    report: Optional[Report] = None
    quick: Optional[QuickReport] = None
    startupId: Optional[str] = None
    questionsAsked: int = 0
    finishedEarly: bool = False
    trigger: Optional[str] = None
    preparingFor: str = ""
    deadlineOn: Optional[str] = None


@app.post("/api/memory/save")
async def save_run(req: SaveRunRequest, who: Principal = Depends(require_user)):
    """Persist a finished run: version, session, facts, report, commitments.

    Wrapped end to end. A founder who has just answered thirty questions must
    never lose their report because a database call failed.
    """
    from . import report_integrity
    if not db.configured():
        raise HTTPException(503, "Saving is not configured on this server.")
    for result in (req.report, req.quick):
        # A signature we cannot confirm is dropped, so the report is saved as
        # unsigned. Rejecting it would cost the founder their report and stop
        # nobody: an unsigned report is accepted anyway.
        if result is not None and getattr(result, "signature", None) and report_integrity.status(result) != "verified":
            result.signature = None
    try:
        found = await memory.ensure_startup(who, req.profile, req.startupId)
        if not found:
            raise HTTPException(502, "Could not save this startup.")
        startup, version = found["startup"], found["version"]

        session_id = await memory.start_session(
            who, startup["id"], (version or {}).get("id"),
            req.depth, req.archetype, req.trigger,
        )
        if session_id:
            await memory.finish_session(
                who, session_id, req.questionsAsked, req.finishedEarly)
            if req.checklist:
                await memory.save_facts(who, session_id, startup["id"], req.checklist)

        report_id = None
        if req.report is not None:
            report_id = await memory.save_report(
                who, startup["id"], session_id, req.report, "full")
            # A saved analysis remains private until the founder explicitly
            # publishes that version through the listing workflow.
        elif req.quick is not None:
            report_id = await memory.save_report(
                who, startup["id"], session_id, req.quick, "quick")

        if req.preparingFor or req.deadlineOn:
            await memory.set_deadline(
                who, startup["id"], req.preparingFor, req.deadlineOn)

        return {"startupId": startup["id"], "sessionId": session_id,
                "reportId": report_id,
                "versionNo": (version or {}).get("version_no")}
    except HTTPException:
        raise
    except Exception as e:
        log.exception("saving a run failed")
        raise HTTPException(502, "Your report is fine, but saving it failed.") from e


class CommitmentUpdate(BaseModel):
    status: Literal["open", "done", "abandoned"]


@app.patch("/api/commitments/{commitment_id}")
async def update_commitment(commitment_id: str, req: CommitmentUpdate,
                            who: Principal = Depends(require_user)):
    """\"Last time you said you would speak to ten students. Did you?\""""
    if not db.configured():
        raise HTTPException(503, "Saving is not configured on this server.")
    patch: dict = {"status": req.status}
    if req.status != "open":
        patch["resolved_at"] = datetime.now(timezone.utc).isoformat()
    rows = await db.update("commitments", who.token,
                           {"id": f"eq.{commitment_id}"}, patch)
    if not rows:
        raise HTTPException(404, "No such commitment.")
    return rows[0]


class EvidenceRequest(BaseModel):
    startupId: str
    method: Literal["conversation", "survey", "observation", "other"] = "conversation"
    who: str = Field(default="", max_length=300)
    count: Optional[int] = None
    whatTheyLearned: str = Field(default="", max_length=2000)
    surprisedThem: str = Field(default="", max_length=2000)
    collectedAt: Optional[str] = None


@app.post("/api/evidence")
async def add_evidence(req: EvidenceRequest,
                       principal: Principal = Depends(require_user)):
    """What the founder learned from their OWN customers.

    This is the table that lets the Problem score rise honestly: the evidence is
    logged rather than asserted.
    """
    if not db.configured():
        raise HTTPException(503, "Saving is not configured on this server.")
    rows = await db.insert("customer_evidence", {
        "startup_id": req.startupId, "user_id": principal.user_id,
        "method": req.method, "who": req.who or None, "count": req.count,
        "what_they_learned": req.whatTheyLearned or None,
        "surprised_them": req.surprisedThem or None,
        "collected_at": req.collectedAt,
    }, principal.token)
    return rows[0] if rows else {}


# ---------------------------------------------------------------- founders and investors
# Founder profile + startup listing, and the investor side that reads them.
# Who may read what is enforced by Row Level Security (migrations/002); every
# call carries the caller's own token, exactly like the memory endpoints.


def _storage() -> None:
    if not db.configured():
        raise HTTPException(503, "Saving is not configured on this server.")


async def _guarded(coro):
    """Database errors become a readable 502 instead of a stack trace."""
    try:
        return await coro
    except HTTPException:
        raise
    except Exception as e:
        log.exception("marketplace call failed")
        raise HTTPException(502, "Could not reach the database. Try again.") from e


@app.get("/api/founder")
async def founder_overview(who: Principal = Depends(require_user)):
    """The founder's profile, each startup's listing, and intros received."""
    _storage()
    return await _guarded(marketplace.founder_overview(who))


@app.post("/api/founder/profile")
async def save_founder_profile(body: marketplace.FounderProfileIn,
                               who: Principal = Depends(require_user)):
    _storage()
    return await _guarded(marketplace.save_founder_profile(who, body))


@app.post("/api/founder/listing")
async def save_listing(body: marketplace.ListingIn, who: Principal = Depends(require_user)):
    """Create or update a startup's listing. published=true shows it on the public
    investor page, with the newest full report."""
    _storage()
    return await _guarded(marketplace.save_listing(who, body))


@app.get("/api/investor/me")
async def investor_me(who: Principal = Depends(require_user)):
    _storage()
    return {"investor": await _guarded(marketplace.investor_me(who))}


@app.post("/api/investor/profile")
async def save_investor(body: marketplace.InvestorIn, who: Principal = Depends(require_user)):
    """The investor's name and contact, shown to founders they ask to meet."""
    _storage()
    return await _guarded(marketplace.save_investor(who, body))


@app.get("/api/investor/startups")
async def browse_startups(who: Optional[Principal] = Depends(optional_user)):
    """Public: published startups only, signed in or not."""
    _storage()
    return {"startups": await _guarded(marketplace.browse(who))}


@app.get("/api/investor/startups/{startup_id}")
async def startup_detail(startup_id: str, who: Optional[Principal] = Depends(optional_user)):
    """Public: the founder profile, startup profile and full report of a published startup."""
    _storage()
    return await _guarded(marketplace.startup_detail(who, startup_id))


@app.post("/api/investor/intro")
async def request_intro(body: marketplace.IntroIn, who: Principal = Depends(require_user)):
    _storage()
    return await _guarded(marketplace.request_intro(who, body))


# ---------------------------------------------------------------- revenue proof: first check
# The founder's browser uploads the PDF straight to a private bucket, then calls
# this. The server fetches the file with the founder's own token, looks at it,
# has Claude read it, and stores what it found. It never switches the
# "Revenue verified" badge on: a person on the team does that (see proofcheck.py).


class ProofCheckRequest(BaseModel):
    proofId: str = Field(min_length=10, max_length=60)
    # The upload card says an AI model reads the file. The check runs only when
    # the browser confirms the founder was shown that.
    consent: bool = False


@app.post("/api/revenue-proof/check")
async def check_revenue_proof(req: ProofCheckRequest, who: Principal = Depends(require_user)):
    _storage()
    return await _guarded(proofcheck.run(who, req.proofId, req.consent))
