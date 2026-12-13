"""
The market research agent.

The rule it exists to enforce: a market figure is the first number a selection
panel attacks, so it is only ever stated when a fetched page backs it. Everything
else here is in service of that.
"""
import asyncio
import pytest

from app import market
from app.models import AreaState, ProbeArea, StartupProfile, Turn, Verdict


def run(coro):
    return asyncio.run(coro)


PROFILE = StartupProfile(
    name="InternMatch", oneLiner="Helps college students find internships",
    industry="education", targetCustomer="final-year engineering students",
    country="India", stage="idea",
)


class FakeResult:
    def __init__(self, title, url, snippet=""):
        self.title, self.url, self.snippet = title, url, snippet


EXTRACTED = {
    "summary": "Published figures cover engineering graduates nationally, not internships.",
    "findings": [
        {"label": "Size of the segment", "claim": "India produces roughly this many engineering graduates a year",
         "figure": "1.5 million", "period": "2026", "citations": [1]},
        {"label": "Growth", "claim": "Internship postings grew year on year",
         "figure": "22%", "period": "2026", "citations": []},
        {"label": "What they spend", "claim": "No published figure was found for what students spend on this",
         "figure": "", "period": "", "citations": []},
    ],
    "notFound": ["spend per student"],
}
RECONCILED = {
    "verdict": "founder_too_small",
    "gap": "Your estimate covers one campus; the published figure is national.",
    "whatToCount": "Count final-year students in your own college first.",
}


def _stub(monkeypatch, results, extracted=EXTRACTED):
    async def fake(prompt, **kw):
        if "web search queries" in prompt:
            return {"queries": ["engineering graduates india 2026", "internship market india"]}
        if "Pull out what the results" in prompt:
            return extracted
        return RECONCILED
    monkeypatch.setattr(market, "complete_json", fake)

    async def fake_many(queries, n=5):
        return results
    monkeypatch.setattr(market, "search_many", fake_many)
    monkeypatch.setattr(market, "has_search", lambda: bool(results))


# ---------- the rule that matters ----------

def test_a_figure_without_a_source_is_dropped(monkeypatch):
    _stub(monkeypatch, [FakeResult("AICTE report", "https://aicte.gov.in/report", "India produces 1.5 million graduates.")])
    out = run(market.build(PROFILE, [], []))

    sized = next(f for f in out.findings if f.label == "Size of the segment")
    growth = next(f for f in out.findings if f.label == "Growth")

    assert sized.figure == "1.5 million" and sized.verified is True
    assert growth.figure == "", "22% had no citation and must not be stated"
    assert growth.verified is False


def test_the_claim_survives_even_when_the_figure_is_dropped(monkeypatch):
    """Losing the number should not lose the finding. 'No published figure was
    found' is itself useful."""
    _stub(monkeypatch, [FakeResult("AICTE", "https://aicte.gov.in")])
    out = run(market.build(PROFILE, [], []))
    growth = next(f for f in out.findings if f.label == "Growth")
    assert growth.claim, "the claim was thrown away with the figure"


def test_with_no_search_key_nothing_is_presented_as_researched(monkeypatch):
    _stub(monkeypatch, [])
    out = run(market.build(PROFILE, [], []))
    assert out.researched is False
    assert all(f.figure == "" for f in out.findings), "no figure may be stated unresearched"
    assert out.summary, "the section must still say something useful"


def test_a_dead_search_provider_does_not_lose_the_section(monkeypatch):
    async def boom(queries, n=5):
        raise RuntimeError("provider down")
    _stub(monkeypatch, [FakeResult("x", "https://x.com")])
    monkeypatch.setattr(market, "search_many", boom)
    monkeypatch.setattr(market, "has_search", lambda: True)

    out = run(market.build(PROFILE, [], []))
    assert out.researched is False
    assert out.summary


def test_a_broken_model_response_yields_an_honest_empty_section(monkeypatch):
    async def broken(prompt, **kw):
        return None
    monkeypatch.setattr(market, "complete_json", broken)
    monkeypatch.setattr(market, "has_search", lambda: False)

    out = run(market.build(PROFILE, [], []))
    assert out.findings == []
    assert "bottom-up" in out.summary, "it should point them at their own count"


# ---------- the founder's own number ----------

def test_the_founders_estimate_is_read_from_the_interview():
    checklist = [AreaState(area=ProbeArea.MARKET_SIZE, label="How many people",
                           verdict=Verdict.ANSWERED, probeCount=1,
                           known="about 4,000 students in my college")]
    assert "4,000" in market.founder_estimate(checklist, [])


def test_it_falls_back_to_the_transcript_when_no_fact_was_extracted():
    transcript = [Turn(area=ProbeArea.MARKET_SIZE, question="How many?",
                       answer="Maybe 4,000 in my college")]
    assert "4,000" in market.founder_estimate([], transcript)


def test_no_estimate_is_reported_honestly_rather_than_invented():
    assert market.founder_estimate([], []) == ""


def test_the_two_numbers_are_put_side_by_side(monkeypatch):
    """The point of the agent: their number and the world's, compared."""
    _stub(monkeypatch, [FakeResult("AICTE", "https://aicte.gov.in")])
    checklist = [AreaState(area=ProbeArea.MARKET_SIZE, label="How many people",
                           verdict=Verdict.ANSWERED, probeCount=1,
                           known="about 4,000 students in my college")]
    out = run(market.build(PROFILE, [], checklist))

    assert out.founderEstimate and "4,000" in out.founderEstimate
    assert out.verdict == "founder_too_small"
    assert out.gap
    assert out.whatToCount, "it must name the cheap thing they can count themselves"


def test_an_unknown_verdict_from_the_model_is_not_trusted(monkeypatch):
    _stub(monkeypatch, [FakeResult("x", "https://x.com")])

    async def odd(prompt, **kw):
        if "web search queries" in prompt:
            return {"queries": ["a"]}
        if "Pull out what the results" in prompt:
            return EXTRACTED
        return {"verdict": "spectacular", "gap": "g", "whatToCount": "c"}
    monkeypatch.setattr(market, "complete_json", odd)

    out = run(market.build(PROFILE, [], []))
    assert out.verdict in ("aligned", "founder_too_small", "founder_too_large",
                           "not_comparable", "no_estimate")


def test_sources_are_deduplicated_across_findings(monkeypatch):
    shared = {"summary": "s", "findings": [
        {"label": "A", "claim": "a", "figure": "1", "citations": [1]},
        {"label": "B", "claim": "b", "figure": "2", "citations": [1, 2]},
    ]}
    _stub(monkeypatch, [FakeResult("One", "https://one.com"),
                        FakeResult("Two", "https://two.com")], extracted=shared)
    out = run(market.build(PROFILE, [], []))
    assert [s.url for s in out.sources] == ["https://one.com", "https://two.com"]
