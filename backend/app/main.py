import logging
import time
from collections import defaultdict, deque

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response

from . import analyst, engine, evaluator, explain, glossary, investor, pdf, pitch, questioner
from .config import get_settings
from .model_client import AllModelsFailed, NoAPIKey
from .models import (
    AREA_HINTS, AREA_LABELS, ARCHETYPES, InvestorRequest, Message, PitchDebrief, QuickReport,
    PitchDebriefRequest, PitchTurnRequest, PitchTurnResponse, Report,
    ProbeArea, ReportRequest, StartRequest, StartResponse, Turn, TurnRequest, TurnResponse,
    Verdict,
)

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("aiventra")

settings = get_settings()
app = FastAPI(title="Aiventra API", version="0.1.0")

_cors: dict = {
    "allow_origins": settings.allowed_origins,
    "allow_credentials": False,
    "allow_methods": ["GET", "POST", "OPTIONS"],
    "allow_headers": ["Content-Type"],
}
if settings.allowed_origin_regex:
    _cors["allow_origin_regex"] = settings.allowed_origin_regex

app.add_middleware(CORSMiddleware, **_cors)

log.info("CORS origins=%s regex=%r", settings.allowed_origins, settings.allowed_origin_regex)

_HITS: dict[str, deque] = defaultdict(deque)
_LIMIT, _WINDOW = 60, 60.0


@app.middleware("http")
async def rate_limit(request: Request, call_next):
    # Engineering rule 2: NEVER rate-limit CORS preflight. An OPTIONS returning
    # 429 takes the whole site down with an opaque "couldn't reach the server".
    if request.method == "OPTIONS":
        return await call_next(request)

    ip = request.client.host if request.client else "unknown"
    now = time.time()
    hits = _HITS[ip]
    while hits and now - hits[0] > _WINDOW:
        hits.popleft()
    if len(hits) >= _LIMIT:
        return JSONResponse({"detail": "Too many requests. Wait a minute."}, status_code=429)
    hits.append(now)
    return await call_next(request)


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


@app.get("/api/glossary")
async def get_glossary():
    """Every business term the product uses, in plain English. Powers the help panel."""
    return {"terms": glossary.all_terms()}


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
    }


@app.post("/api/interview/start", response_model=StartResponse)
async def start(req: StartRequest):
    checklist = engine.fresh_checklist(req.depth)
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
    )
    return StartResponse(
        reply=Message(id="m0", role="ai", text=ask.question, area=move.area,
                      hint=AREA_HINTS.get(move.area), options=ask.options,
                      terms=glossary.terms_for(move.area)),
        checklist=checklist,
    )


@app.post("/api/interview/turn", response_model=TurnResponse)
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
    move = engine.decide_next(
        checklist, req.archetype, turn_number, engine.max_turns_for(req.depth),
        current_area=area, depth=req.depth,
    )

    if move.action == "end" or move.area is None:
        return TurnResponse(
            reply=Message(
                id=f"m{turn_number}", role="ai",
                text="That is everything I need. Generating your analysis now.",
                verdict=result.verdict, missing=result.missing or None,
            ),
            checklist=checklist, done=True, turnNumber=turn_number,
        )

    is_gap_fill = move.action == "fill_gap"
    is_follow_up = move.action in ("follow_up", "fill_gap")
    transcript = list(req.transcript)
    transcript[-1] = current.model_copy(update={"answer": req.answer, "verdict": result.verdict})

    ask = await questioner.ask(
        req.profile, req.archetype, move.area, is_follow_up, transcript,
        suggested_followup=result.followup, missing=result.missing,
        unclear=result.verdict is Verdict.UNCLEAR,
        gap_fill=is_gap_fill,
        known=engine.known_for(checklist, move.area),
        established=engine.established(checklist),
    )

    return TurnResponse(
        reply=Message(
            id=f"m{turn_number}", role="ai", text=ask.question, area=move.area,
            isFollowUp=is_follow_up, verdict=result.verdict, missing=result.missing or None,
            hint=AREA_HINTS.get(move.area), options=ask.options,
            terms=glossary.terms_for(move.area),
            isGapFill=is_gap_fill,
        ),
        checklist=checklist, done=False, turnNumber=turn_number,
    )


@app.post("/api/report", response_model=Report)
async def report(req: ReportRequest):
    if not req.transcript:
        raise HTTPException(422, "Cannot build a report from an empty transcript.")
    return await analyst.build_report(req.profile, req.transcript)


@app.post("/api/report/quick", response_model=QuickReport)
async def report_quick(req: ReportRequest):
    if not req.transcript:
        raise HTTPException(422, "Cannot build a report from an empty transcript.")
    return await analyst.build_quick_report(req.profile, req.transcript)


@app.post("/api/investor")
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
        raise HTTPException(500, f"PDF rendering failed: {e}")
    name = "".join(c for c in report_body.profile.name if c.isalnum() or c in "-_") or "report"
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{name}-readiness-report.pdf"'},
    )


@app.post("/api/pitch/turn", response_model=PitchTurnResponse)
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


@app.post("/api/pitch/debrief", response_model=PitchDebrief)
async def pitch_debrief(req: PitchDebriefRequest):
    if not req.history:
        raise HTTPException(422, "Cannot debrief an empty meeting.")
    return await pitch.debrief(req.profile, req.report, req.history)
