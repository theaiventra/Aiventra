"""
Live sector intelligence.

The competitor agent answers "who else does this". This answers "what is
happening in this space right now" — funding rounds, acquisitions, launches,
shutdowns, rule changes.

    "AI platform for dentists"
              ↓
    derive the sector, search for recent events
              ↓
    extract events, each with a date and the page it came from
              ↓
    read the pattern: is this space quiet, active, crowded or consolidating?
              ↓
    live intelligence

Three things this module is strict about, because they are what separate real
intelligence from a confident-sounding summary:

  - **A date, or it is not news.** An event with no date is nearly useless to a
    founder, so undated items are kept but clearly marked.
  - **Shutdowns count as much as raises.** Two companies failing at this is more
    informative than one raising, and a model left to itself will report only
    the good news.
  - **Finding nothing is a finding.** For a narrow space it is common, and it
    cuts both ways: an untouched opportunity, or no market. Say both rather than
    padding the section.

A funding round in the founder's exact space is simultaneously validation and a
threat. The prompt is required to say both, because reporting only one is the
kind of half-truth that gets a founder caught out in a meeting.
"""
import logging
from datetime import datetime, timezone

from .models import LiveIntelligence, MarketSignal, Source, StartupProfile, Turn
from .model_client import complete_json
from .research import as_context, has_search, search_many

log = logging.getLogger("aiventra.signals")

SYSTEM = """You are a sector analyst reporting only what the search results actually show.

Absolute rules:
- Every event must come from the results. Never recall one from memory, however confident.
- Cite the numbered result for each event. An event with no citation is discarded.
- Report an amount or a valuation ONLY if the result states it. Never estimate or convert.
- Include bad news. Shutdowns, failed rounds and pivots away from this space are as
  important as raises, and a founder who only hears good news has been misled.
- If the results show nothing recent, say exactly that. Do not pad.
- Dates matter more than anything here. If a result does not give one, leave the date empty.
- British English. No em dashes.
Output ONLY a valid JSON object. No prose, no code fences."""

KINDS = ("funding", "acquisition", "launch", "shutdown", "regulation", "other")
HEAT = ("quiet", "active", "crowded", "consolidating", "unknown")


def _ctx(profile: StartupProfile) -> str:
    return f"""THE STARTUP
Name: {profile.name}
What it does: {profile.oneLiner}
Industry: {profile.industry or 'unspecified'}
Target customer: {profile.targetCustomer or 'unspecified'}
Country: {profile.country or 'India'}
Today: {datetime.now(timezone.utc).strftime('%d %B %Y')}"""


async def _queries(ctx: str) -> list[str]:
    data = await complete_json(
        f"""{ctx}

Write 6 web search queries that would surface what has happened in this space recently.

Cover all of: funding rounds by companies doing something similar; acquisitions in this
space; new product launches; companies that shut down or pivoted away; and any regulatory
or platform change that affects it.

Aim at the sector, not at this one company — nobody has written about them yet. Include the
current year and the country where it matters.

Return JSON: {{"queries": ["...", "...", "...", "...", "...", "..."]}}""",
        system="You write precise web search queries. Output only JSON.",
        max_tokens=450, temperature=0.3,
    ) or {}
    return [str(q).strip() for q in (data.get("queries") or []) if str(q).strip()][:6]


async def _read(ctx: str, evidence: str) -> dict:
    """Extract the events and read the pattern in one call, since the evidence is
    already in front of the model and a second pass would only cost latency."""
    return await complete_json(
        f"""{ctx}

SEARCH RESULTS:
{evidence}

Report what has actually happened in this space, from these results only. Up to 6 events.

Then read the overall pattern, and say what it means for THIS founder specifically. If a
company raised money doing something close to this, that is both encouraging and a warning —
say both. If companies have shut down doing this, that is the most useful signal here.

"heat" must be one of: quiet (little happening), active (steady movement),
crowded (many funded players), consolidating (acquisitions concentrating the space),
unknown (the results do not support a judgement).

Return JSON:
{{"summary":"<2-3 sentences on what the results actually show>",
  "heat":"quiet|active|crowded|consolidating|unknown",
  "signals":[{{
    "kind":"funding|acquisition|launch|shutdown|regulation|other",
    "headline":"<one sentence, factual>",
    "who":"<the company or body involved>",
    "amount":"<only if the result states it, else empty>",
    "date":"<as stated, e.g. March 2026, else empty>",
    "soWhat":"<one sentence: why this matters to this founder>",
    "citations":[<result numbers>]
  }}],
  "whatThisMeans":"<3-4 sentences, even-handed. Name the opportunity AND the threat.>",
  "nothingFoundOn":["<angles the results gave nothing on>"]}}""",
        system=SYSTEM, max_tokens=2600, temperature=0.3,
    ) or {}


def _cited(citations, results) -> list[Source]:
    out: list[Source] = []
    for c in citations or []:
        try:
            i = int(c) - 1
        except (TypeError, ValueError):
            continue
        if 0 <= i < len(results):
            out.append(Source(title=results[i].title[:140], url=results[i].url))
    return out


def _pick(v, allowed, default):
    return v if v in allowed else default


async def build(profile: StartupProfile, transcript: list[Turn]) -> LiveIntelligence:
    ctx = _ctx(profile)
    searched_at = datetime.now(timezone.utc).strftime("%d %B %Y")
    researched = has_search()

    results = []
    if researched:
        try:
            results = await search_many(await _queries(ctx), n=5)
        except Exception as e:
            log.warning("signal search failed: %s", e)
            results = []
    researched = researched and bool(results)

    if not researched:
        # No search key, or every provider failed. Say so rather than falling
        # back to the model's recollection, which is exactly the stale,
        # confident-sounding summary this agent exists to replace.
        return LiveIntelligence(
            researched=False, searchedAt=searched_at, heat="unknown",
            summary=(
                "Live web research is not switched on, so nothing below is based on current "
                "news. What a model remembers about a sector goes out of date quietly, which "
                "is worse than saying nothing."
            ),
            whatThisMeans=(
                "Before any pitch, search for recent funding and acquisitions in your space "
                "yourself. A panel will know what happened last month and will expect you to."
            ),
        )

    evidence = as_context(results)
    try:
        read = await _read(ctx, evidence)
    except Exception as e:
        log.warning("signal reading failed: %s", e)
        read = {}

    signals: list[MarketSignal] = []
    for sg in (read.get("signals") or [])[:6]:
        if not isinstance(sg, dict) or not str(sg.get("headline", "")).strip():
            continue
        srcs = _cited(sg.get("citations"), results)
        if not srcs:
            continue        # an uncited event is a recollection, not news
        signals.append(MarketSignal(
            kind=_pick(sg.get("kind"), KINDS, "other"),
            headline=str(sg.get("headline", ""))[:300],
            who=str(sg.get("who", ""))[:120],
            amount=str(sg.get("amount", ""))[:80],
            date=str(sg.get("date", ""))[:40],
            soWhat=str(sg.get("soWhat", ""))[:300],
            sources=srcs,
        ))

    summary = str(read.get("summary", ""))[:600]
    if not signals:
        summary = summary or (
            "Nothing recent was found in this specific space. For a narrow market that is "
            "common, and it cuts both ways: either nobody has moved on it yet, or there is "
            "not enough of a market to attract anyone."
        )

    return LiveIntelligence(
        researched=True,
        searchedAt=searched_at,
        heat=_pick(read.get("heat"), HEAT, "unknown"),
        summary=summary,
        signals=signals,
        whatThisMeans=str(read.get("whatThisMeans", ""))[:800],
        nothingFoundOn=[str(x)[:120] for x in (read.get("nothingFoundOn") or [])[:4]
                        if str(x).strip()],
        sources=[s for sg in signals for s in sg.sources][:12],
    )
