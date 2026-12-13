"""
The competitor pipeline's one promise: a claim is only stated as fact if it
traces to a page we actually fetched. These tests exist to stop that promise
quietly eroding.
"""
import asyncio
import pytest

from app import competitors, research
from app.models import StartupProfile, Turn


def run(coro):
    # asyncio.run, not get_event_loop().run_until_complete — the latter raises
    # "no current event loop" on Python 3.12+ instead of quietly creating one.
    return asyncio.run(coro)


PROFILE = StartupProfile(
    name="Aiventra", oneLiner="An AI that interviews founders and grades the business",
    industry="B2B SaaS", targetCustomer="pre-seed founders", country="India",
)
TRANSCRIPT = [Turn(question="Who else does this?", answer="Mostly ChatGPT.")]


class FakeResult:
    def __init__(self, title, url, snippet=""):
        self.title, self.url, self.snippet = title, url, snippet


IDENTIFIED = {
    "summary": "Crowded at the free end.",
    "competitors": [
        {"name": "Yoodli", "type": "direct", "whatItDoes": "AI speech coach",
         "pricing": "$8/mo", "weaknesses": "Coaches delivery only",
         "threat": "high", "citations": [1]},
        {"name": "GhostCorp", "type": "direct", "whatItDoes": "Invented from memory",
         "pricing": "$999/mo", "threat": "critical", "citations": []},
    ],
}
GAPS = {"gaps": [{"gap": "Nobody grades substance", "confidence": "observed"}]}
DIFF = {"differentiation": [{"area": "Pricing", "difficulty": "low", "impact": "high"}],
        "positioning": "The one that argues back.", "doNotCopy": ["Gated signup"]}


def _stub_model(monkeypatch, ident=IDENTIFIED):
    async def fake(prompt, **kw):
        if "web search queries" in prompt:
            return {"queries": ["ai pitch coach", "founder feedback tool"]}
        if "Identify up to" in prompt:
            return ident
        if "underserved" in prompt:
            return GAPS
        return DIFF
    monkeypatch.setattr(competitors, "complete_json", fake)


def _stub_search(monkeypatch, results):
    async def fake_many(queries, n=5):
        return results
    monkeypatch.setattr(competitors, "search_many", fake_many)
    monkeypatch.setattr(competitors, "has_search", lambda: bool(results))


def test_a_competitor_with_no_source_is_marked_unverified(monkeypatch):
    _stub_model(monkeypatch)
    _stub_search(monkeypatch, [FakeResult("Yoodli pricing", "https://yoodli.ai/pricing", "Plans from $8/mo.")])
    out = run(competitors.build(PROFILE, TRANSCRIPT))

    cited = next(c for c in out.competitors if c.name == "Yoodli")
    uncited = next(c for c in out.competitors if c.name == "GhostCorp")

    assert cited.verified is True
    assert cited.sources[0].url == "https://yoodli.ai/pricing"
    assert uncited.verified is False
    assert uncited.sources == []


def test_pricing_is_dropped_when_no_page_backs_it(monkeypatch):
    """A wrong price quoted at a founder in a meeting is the worst failure here."""
    _stub_model(monkeypatch)
    _stub_search(monkeypatch, [FakeResult("Yoodli pricing", "https://yoodli.ai/pricing", "Plans from $8/mo.")])
    out = run(competitors.build(PROFILE, TRANSCRIPT))

    assert next(c for c in out.competitors if c.name == "Yoodli").pricing == "$8/mo"
    assert next(c for c in out.competitors if c.name == "GhostCorp").pricing == ""


def test_without_a_search_key_the_block_is_flagged_not_faked(monkeypatch):
    _stub_model(monkeypatch)
    _stub_search(monkeypatch, [])
    out = run(competitors.build(PROFILE, TRANSCRIPT))

    assert out.researched is False
    assert out.competitors, "it should still name alternatives, just unverified"
    assert all(c.verified is False for c in out.competitors)
    assert all(c.pricing == "" for c in out.competitors)


def test_a_search_failure_does_not_lose_the_analysis(monkeypatch):
    _stub_model(monkeypatch)

    async def boom(queries, n=5):
        raise RuntimeError("provider down")
    monkeypatch.setattr(competitors, "search_many", boom)
    monkeypatch.setattr(competitors, "has_search", lambda: True)

    out = run(competitors.build(PROFILE, TRANSCRIPT))
    assert out.researched is False
    assert out.differentiation, "differentiation should survive a dead search provider"


def test_gaps_and_differentiation_come_through(monkeypatch):
    _stub_model(monkeypatch)
    _stub_search(monkeypatch, [FakeResult("Yoodli", "https://yoodli.ai")])
    out = run(competitors.build(PROFILE, TRANSCRIPT))

    assert out.gaps[0].confidence == "inferred"
    assert out.differentiation[0].area == "Pricing"
    assert out.positioning == "The one that argues back."
    assert out.doNotCopy == ["Gated signup"]


def test_a_broken_model_response_yields_an_empty_block_not_a_crash(monkeypatch):
    async def broken(prompt, **kw):
        return None
    monkeypatch.setattr(competitors, "complete_json", broken)
    _stub_search(monkeypatch, [])

    out = run(competitors.build(PROFILE, TRANSCRIPT))
    assert out.competitors == []
    assert out.summary, "the summary must never be blank in the report"


def test_report_sources_are_deduped_across_competitors(monkeypatch):
    shared = {"summary": "s", "competitors": [
        {"name": "A", "citations": [1]}, {"name": "B", "citations": [1, 2]}]}
    _stub_model(monkeypatch, ident=shared)
    _stub_search(monkeypatch, [FakeResult("One", "https://one.com"),
                               FakeResult("Two", "https://two.com")])
    out = run(competitors.build(PROFILE, TRANSCRIPT))
    assert [s.url for s in out.sources] == ["https://one.com", "https://two.com"]


def test_search_layer_returns_empty_rather_than_raising_without_a_key(monkeypatch):
    s = research.get_settings()
    monkeypatch.setattr(s, "tavily_key", "")
    monkeypatch.setattr(s, "brave_key", "")
    monkeypatch.setattr(s, "serper_key", "")
    assert research.has_search() is False
    assert run(research.search("anything")) == []


def test_empty_search_provider_falls_through(monkeypatch):
    from types import SimpleNamespace
    async def empty(query, n):
        return []
    async def found(query, n):
        return [research.SearchResult("source", "https://example.com", "evidence")]
    monkeypatch.setattr(research, "has_search", lambda: True)
    monkeypatch.setattr(research, "get_settings", lambda: SimpleNamespace(search_chain=["empty", "found"]))
    monkeypatch.setattr(research, "_PROVIDERS", {"empty": empty, "found": found})
    assert run(research.search("test"))[0].url == "https://example.com"


def test_a_link_without_a_price_excerpt_does_not_validate_price(monkeypatch):
    _stub_model(monkeypatch)
    _stub_search(monkeypatch, [FakeResult("Yoodli features", "https://yoodli.ai", "Roleplay practice.")])
    out = run(competitors.build(PROFILE, TRANSCRIPT))
    assert next(c for c in out.competitors if c.name == "Yoodli").pricing == ""


def test_citations_cannot_reference_unshown_search_results():
    results = [FakeResult(str(i), f"https://example.com/{i}", "Price $8/mo.") for i in range(20)]
    assert not research.cited_results([19, True, 1.5, 0], results)
    assert research.excerpt_contains("$8/mo", [1], results)
    assert not research.excerpt_contains("$80/mo", [1], results)
