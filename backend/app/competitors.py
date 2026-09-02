"""
Competitor research pipeline.

    founder interview
          v
    extract search terms          (model)
          v
    search the web                (research.py, concurrent)
          v
    identify direct / indirect / substitute competitors, grounded in results
          v
    extract what they do, pricing, audience, positioning
          v
    strengths and weaknesses
          v
    gap analysis  +  differentiation engine   (concurrent)
          v
    competitive intelligence

The rule that shapes everything here: a competitor claim is only presented as
fact if it traces to a page we actually fetched. Without a search key the
pipeline still runs, but the whole block is flagged unverified so the UI can say
so. Inventing a plausible competitor would be worse than finding none.
"""
import asyncio
import logging

from .models import (
    Competitor, CompetitiveIntelligence, DifferentiationPlay, MarketGap,
    Source, StartupProfile, Turn,
)
from .model_client import complete_json
from .research import as_context, has_search, search_many

log = logging.getLogger("aiventra.competitors")

SYSTEM = """You are a competitive research analyst. You are careful and you never guess.

Absolute rules:
- Only state something as fact if it appears in the search results you are given.
- If pricing, features or customer complaints are not in the results, leave those
  fields empty rather than filling them from memory. An empty field is fine.
- Cite the numbered result you used. A claim with no citation will be discarded.
- Distinguish what you OBSERVED in the results from what you INFER from it.
- Never invent a company. Never invent a price. Never invent a review quote.
- British English. No em dashes.
Output ONLY a valid JSON object. No prose, no code fences."""


def _ctx(profile: StartupProfile, transcript: list[Turn]) -> str:
    answers = "\n".join(
        f"- {t.answer}" for t in transcript if t.answer
    ) or "(no answers recorded)"
    return f"""THE STARTUP
Name: {profile.name}
What it does: {profile.oneLiner}
Industry: {profile.industry or 'unspecified'}
Target customer: {profile.targetCustomer or 'unspecified'}
Country: {profile.country or 'unspecified'}

WHAT THE FOUNDER SAID:
{answers}"""


async def _search_terms(ctx: str) -> list[str]:
    """What to actually type into a search engine to find this startup's rivals."""
    data = await complete_json(
        f"""{ctx}

Write 5 web search queries that would surface the products this startup competes with.
Cover three angles:
- direct: products doing almost the same thing
- indirect: products solving the same problem a different way
- substitute: what someone would use instead, including free tools and manual methods

Return JSON: {{"queries": ["...", "...", "...", "...", "..."]}}""",
        system="You write precise web search queries. Output only JSON.",
        max_tokens=400, temperature=0.3,
    ) or {}
    qs = [str(q).strip() for q in (data.get("queries") or []) if str(q).strip()][:5]
    return qs


async def _identify(ctx: str, evidence: str) -> dict:
    return await complete_json(
        f"""{ctx}

SEARCH RESULTS:
{evidence}

Identify up to 6 products or services this startup competes with. Include at least one
free or manual alternative, because "do nothing" and "use a spreadsheet" are real
competitors.

For each, fill in ONLY what the search results support. Leave a field as "" if the
results do not say. Do not fill gaps from memory.

Return JSON:
{{"summary":"<2-3 sentences on how crowded this space looks, based on the results>",
  "competitors":[{{
    "name":"...",
    "type":"direct|indirect|substitute",
    "whatItDoes":"<1-2 sentences>",
    "targetCustomer":"<who it is for, or empty>",
    "pricing":"<only if stated in the results, else empty>",
    "valueProp":"<the promise they make, or empty>",
    "position":"<5-8 words>",
    "strengths":"<1-2 sentences>",
    "weaknesses":"<only weaknesses supported by the results, else empty>",
    "threat":"critical|high|medium|low",
    "citations":[<result numbers you used, e.g. 1, 4>]
  }}]}}""",
        system=SYSTEM, max_tokens=3000, temperature=0.25,
    ) or {}


async def _gaps(ctx: str, evidence: str, comp_json: str) -> dict:
    return await complete_json(
        f"""{ctx}

SEARCH RESULTS:
{evidence}

COMPETITORS FOUND:
{comp_json}

Where does this market appear underserved? Only claim a gap you can point at.
Mark each one "observed" if the search results show it, or "inferred" if it is a
reasonable deduction rather than something you saw stated.

Return JSON:
{{"gaps":[{{"gap":"<short>","evidence":"<what makes you say this>",
  "opportunity":"<what this startup could do about it>",
  "confidence":"observed|inferred"}} x2-4]}}""",
        system=SYSTEM, max_tokens=1600, temperature=0.35,
    ) or {}


async def _differentiate(ctx: str, evidence: str, comp_json: str) -> dict:
    return await complete_json(
        f"""{ctx}

SEARCH RESULTS:
{evidence}

COMPETITORS FOUND:
{comp_json}

How could this startup stand out? Be concrete and specific to this business.
Bad: "improve the user experience." Good: "competitors all require a signup before
you see anything; letting someone try it in one click would be a real difference."

Cover the areas that genuinely apply. Do not force all of them.
Candidates: target customer, pricing, product focus, experience, distribution,
technology, brand, community, speed.

Return JSON:
{{"differentiation":[{{
    "area":"<e.g. Pricing>",
    "marketDoesToday":"<what the competitors do>",
    "yourOpportunity":"<the specific opening>",
    "howToDoIt":"<1-2 concrete sentences>",
    "difficulty":"low|medium|high",
    "impact":"high|medium|low"}} x3-5],
  "positioning":"<one sentence they could use to describe themselves that no competitor could copy>",
  "doNotCopy":["<2-3 things competitors do that this startup should deliberately avoid>"]}}""",
        system=SYSTEM, max_tokens=2200, temperature=0.4,
    ) or {}


def _cited_sources(citations, results) -> list[Source]:
    out = []
    for c in citations or []:
        try:
            i = int(c) - 1
        except (TypeError, ValueError):
            continue
        if 0 <= i < len(results):
            out.append(Source(title=results[i].title[:140], url=results[i].url))
    return out


_TYPES = ("direct", "indirect", "substitute")
_SEV = ("critical", "high", "medium", "low")
_DIFF = ("low", "medium", "high")
_IMPACT = ("high", "medium", "low")


def _pick(v, allowed, default):
    return v if v in allowed else default


async def build(profile: StartupProfile, transcript: list[Turn]) -> CompetitiveIntelligence:
    ctx = _ctx(profile, transcript)
    researched = has_search()

    results = []
    if researched:
        try:
            queries = await _search_terms(ctx)
            results = await search_many(queries, n=5)
        except Exception as e:
            log.warning("competitor search failed: %s", e)
            results = []
    researched = researched and bool(results)

    evidence = as_context(results)

    try:
        found = await _identify(ctx, evidence)
    except Exception as e:
        log.warning("competitor identification failed: %s", e)
        found = {}

    competitors: list[Competitor] = []
    for c in (found.get("competitors") or [])[:6]:
        if not isinstance(c, dict) or not str(c.get("name", "")).strip():
            continue
        srcs = _cited_sources(c.get("citations"), results)
        competitors.append(Competitor(
            name=str(c.get("name"))[:80],
            type=_pick(c.get("type"), _TYPES, "direct"),
            whatItDoes=str(c.get("whatItDoes", ""))[:400],
            targetCustomer=str(c.get("targetCustomer", ""))[:200],
            # a price is only ever shown when a fetched page backs it
            pricing=str(c.get("pricing", ""))[:160] if srcs else "",
            valueProp=str(c.get("valueProp", ""))[:240],
            position=str(c.get("position", ""))[:120],
            strengths=str(c.get("strengths", ""))[:400],
            weaknesses=str(c.get("weaknesses", ""))[:400],
            threat=_pick(c.get("threat"), _SEV, "medium"),
            sources=srcs,
            verified=bool(srcs),
        ))

    comp_json = "\n".join(
        f"- {c.name} ({c.type}): {c.whatItDoes} | weaknesses: {c.weaknesses or 'none found'}"
        for c in competitors
    ) or "(none identified)"

    gaps_d, diff_d = await asyncio.gather(
        _gaps(ctx, evidence, comp_json),
        _differentiate(ctx, evidence, comp_json),
        return_exceptions=False,
    )

    gaps = [
        MarketGap(
            gap=str(g.get("gap", ""))[:160],
            evidence=str(g.get("evidence", ""))[:400],
            opportunity=str(g.get("opportunity", ""))[:400],
            confidence=_pick(g.get("confidence"), ("observed", "inferred"), "inferred"),
        )
        for g in (gaps_d.get("gaps") or [])[:4]
        if isinstance(g, dict) and str(g.get("gap", "")).strip()
    ]

    plays = [
        DifferentiationPlay(
            area=str(d.get("area", ""))[:60] or "Positioning",
            marketDoesToday=str(d.get("marketDoesToday", ""))[:300],
            yourOpportunity=str(d.get("yourOpportunity", ""))[:300],
            howToDoIt=str(d.get("howToDoIt", ""))[:400],
            difficulty=_pick(d.get("difficulty"), _DIFF, "medium"),
            impact=_pick(d.get("impact"), _IMPACT, "medium"),
        )
        for d in (diff_d.get("differentiation") or [])[:5]
        if isinstance(d, dict) and str(d.get("area", "")).strip()
    ]

    all_sources: list[Source] = []
    seen: set[str] = set()
    for c in competitors:
        for s in c.sources:
            if s.url not in seen:
                seen.add(s.url)
                all_sources.append(s)

    summary = str(found.get("summary", ""))[:600]
    if not summary:
        summary = (
            "Every product has alternatives, including doing nothing. The ones below are the "
            "options a customer could realistically reach for instead."
        )

    return CompetitiveIntelligence(
        researched=researched,
        summary=summary,
        competitors=competitors,
        gaps=gaps,
        differentiation=plays,
        positioning=str(diff_d.get("positioning", ""))[:300],
        doNotCopy=[str(x)[:200] for x in (diff_d.get("doNotCopy") or [])[:3] if str(x).strip()],
        sources=all_sources[:12],
    )
