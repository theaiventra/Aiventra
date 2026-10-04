"""
Market research agent.

The market section used to be written entirely from what the founder said, which
meant it restructured their guesses and presented the result as research. This
goes and looks.

    founder's own estimate (from the interview)
                 +
    web search for size, growth and adoption in THEIR specific space
                 ↓
    extract figures, each citing the page it came from
                 ↓
    put the two side by side and name the gap
                 ↓
    market intelligence

The last step is the point. "You estimated 4,000; the published figure for this
segment is nearer 40,000, and here is why that difference matters" is something a
founder cannot get from a chatbot, because it requires holding their number and
the world's number at the same time and being honest about both.

Same sourcing rule as competitors.py: a figure that cannot cite a fetched page
does not get stated. An invented market size is the single most damaging thing
this product could put in a founder's mouth, because it is the number a panel
attacks first.
"""
import asyncio
import logging
from typing import Optional

from .models import (
    AreaState, MarketFinding, MarketIntelligence, ProbeArea, Source, StartupProfile, Turn,
)
from .model_client import complete_json
from .research import as_context, has_search, search_many

log = logging.getLogger("aiventra.market")

SYSTEM = """You are a market analyst who refuses to guess.

Absolute rules:
- State a figure ONLY if it appears in the search results you are given. Cite the numbered
  result it came from. A figure with no citation will be discarded before the founder sees it.
- Never convert, extrapolate or annualise a number into one the source does not state.
- If the results do not contain a figure for something, say so plainly. "No published figure
  was found for this segment" is a useful, honest finding.
- Prefer the narrowest relevant figure. A number for one country or one segment beats a
  global total every time; a global total is almost always the number that gets a founder
  torn apart in a meeting.
- British English. No em dashes.
Output ONLY a valid JSON object. No prose, no code fences."""


def founder_estimate(checklist: list[AreaState], transcript: list[Turn]) -> str:
    """What the founder themselves said about market size, in their own words."""
    for c in checklist or []:
        if c.area is ProbeArea.MARKET_SIZE and c.known:
            return c.known[:300]
    for t in transcript or []:
        if t.area is ProbeArea.MARKET_SIZE and t.answer:
            return t.answer[:300]
    return ""


def _ctx(profile: StartupProfile, estimate: str) -> str:
    return f"""THE STARTUP
Name: {profile.name}
What it does: {profile.oneLiner}
Industry: {profile.industry or 'unspecified'}
Target customer: {profile.targetCustomer or 'unspecified'}
Country: {profile.country or 'India'}

THE FOUNDER'S OWN ESTIMATE OF MARKET SIZE:
{estimate or '(they had not worked this out)'}"""


async def _queries(ctx: str) -> list[str]:
    data = await complete_json(
        f"""{ctx}

Write 5 web search queries that would find real published figures about this market.

Aim at the narrowest useful level. Cover: how many potential customers exist, whether the
segment is growing, what people currently spend on this problem, and any recent shift in
behaviour or regulation. Include the country where it matters.

Return JSON: {{"queries": ["...", "...", "...", "...", "..."]}}""",
        system="You write precise web search queries. Output only JSON.",
        max_tokens=400, temperature=0.3,
    ) or {}
    return [str(q).strip() for q in (data.get("queries") or []) if str(q).strip()][:5]


async def _extract(ctx: str, evidence: str) -> dict:
    return await complete_json(
        f"""{ctx}

SEARCH RESULTS:
{evidence}

Pull out what the results actually establish about this market. Four to six findings.

For each: what it says, the figure if one is given, what period it refers to, and the
numbered results it came from. If the results contain no figure for an angle, still record
the finding with an empty figure and say what is missing.

Return JSON:
{{"summary":"<2-3 sentences on what the published picture actually looks like>",
  "findings":[{{
    "label":"<e.g. Size of the segment, Growth, What they spend today, Recent shift>",
    "claim":"<one sentence, only what the results support>",
    "figure":"<exactly as stated in the source, or empty>",
    "period":"<e.g. 2026, or empty>",
    "citations":[<result numbers>]
  }}],
  "notFound":["<angles the results gave nothing on>"]}}""",
        system=SYSTEM, max_tokens=2200, temperature=0.25,
    ) or {}


async def _reconcile(ctx: str, findings_text: str) -> dict:
    """Compare the founder's number with the published ones, and be honest about both."""
    return await complete_json(
        f"""{ctx}

WHAT THE RESEARCH FOUND:
{findings_text}

Compare the founder's own estimate with the published figures.

Be even-handed. A founder's bottom-up estimate of their own campus or city is often MORE
useful than a large published total, and should be said so when true. A founder with no
estimate at all should be told what to count and where.

Return JSON:
{{"verdict":"<one of: aligned | founder_too_small | founder_too_large | not_comparable | no_estimate>",
  "gap":"<2-3 sentences: how the two compare and which is more useful here, and why>",
  "whatToCount":"<the specific, cheap thing they could count themselves to firm this up>"}}""",
        system=SYSTEM, max_tokens=900, temperature=0.3,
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


_VERDICTS = ("aligned", "founder_too_small", "founder_too_large",
             "not_comparable", "no_estimate")


async def build(profile: StartupProfile, transcript: list[Turn],
                checklist: Optional[list[AreaState]] = None) -> MarketIntelligence:
    estimate = founder_estimate(checklist or [], transcript)
    ctx = _ctx(profile, estimate)
    researched = has_search()

    results = []
    if researched:
        try:
            results = await search_many(await _queries(ctx), n=5)
        except Exception as e:
            log.warning("market search failed: %s", e)
            results = []
    researched = researched and bool(results)
    evidence = as_context(results)

    try:
        found = await _extract(ctx, evidence)
    except Exception as e:
        log.warning("market extraction failed: %s", e)
        found = {}

    findings: list[MarketFinding] = []
    for f in (found.get("findings") or [])[:6]:
        if not isinstance(f, dict) or not str(f.get("claim", "")).strip():
            continue
        srcs = _cited(f.get("citations"), results)
        findings.append(MarketFinding(
            label=str(f.get("label", ""))[:80] or "Finding",
            claim=str(f.get("claim", ""))[:400],
            # A figure is only ever shown when a fetched page backs it. This is
            # the number a selection panel attacks first.
            figure=str(f.get("figure", ""))[:80] if srcs else "",
            period=str(f.get("period", ""))[:40],
            sources=srcs,
            verified=bool(srcs),
        ))

    findings_text = "\n".join(
        f"- {f.label}: {f.claim} {('[' + f.figure + ']') if f.figure else '(no figure found)'}"
        for f in findings
    ) or "(the search found nothing usable)"

    try:
        cmp_ = await _reconcile(ctx, findings_text)
    except Exception as e:
        log.warning("market reconciliation failed: %s", e)
        cmp_ = {}

    all_sources: list[Source] = []
    seen: set[str] = set()
    for f in findings:
        for s in f.sources:
            if s.url not in seen:
                seen.add(s.url)
                all_sources.append(s)

    verdict = str(cmp_.get("verdict", "")).strip()
    if verdict not in _VERDICTS:
        verdict = "no_estimate" if not estimate else "not_comparable"

    summary = str(found.get("summary", ""))[:600] or (
        "No published figures were found for this segment. That is common for a narrow or "
        "new market, and it makes your own bottom-up count the more useful number."
    )

    return MarketIntelligence(
        researched=researched,
        summary=summary,
        founderEstimate=estimate,
        verdict=verdict,
        gap=str(cmp_.get("gap", ""))[:600],
        whatToCount=str(cmp_.get("whatToCount", ""))[:400],
        findings=findings,
        notFound=[str(x)[:120] for x in (found.get("notFound") or [])[:4] if str(x).strip()],
        sources=all_sources[:12],
    )
