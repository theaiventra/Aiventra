"""
Live sector intelligence.

What this guards: a sector summary is the easiest thing in the whole product to
fake convincingly. A model will happily produce "the space is heating up, several
players raised recently" from memory, and it will sound right while being two
years stale. Every rule below exists to make that impossible.
"""
import asyncio
import pytest

from app import signals
from app.models import StartupProfile


def run(coro):
    return asyncio.run(coro)


PROFILE = StartupProfile(
    name="DentAI", oneLiner="An AI platform for dental clinics",
    industry="healthcare", targetCustomer="small dental practices",
    country="India", stage="idea",
)


class FakeResult:
    def __init__(self, title, url, snippet=""):
        self.title, self.url, self.snippet = title, url, snippet


READ = {
    "summary": "Two funded players and one closure in the last year.",
    "heat": "active",
    "signals": [
        {"kind": "funding", "headline": "A dental AI company raised a Series A",
         "who": "ToothCo", "amount": "$12M", "date": "March 2026",
         "soWhat": "Someone is funded to do nearly this.", "citations": [1]},
        {"kind": "shutdown", "headline": "A dental software company closed",
         "who": "MolarSoft", "amount": "", "date": "January 2026",
         "soWhat": "Clinics were hard to sell to.", "citations": [2]},
        {"kind": "funding", "headline": "Remembered from training, not in the results",
         "who": "GhostDental", "amount": "$50M", "date": "2025",
         "soWhat": "n/a", "citations": []},
    ],
    "whatThisMeans": "Funding validates the space and also means you are late to it.",
    "nothingFoundOn": ["regulatory change"],
}


def _stub(monkeypatch, results, read=READ):
    async def fake(prompt, **kw):
        if "web search queries" in prompt:
            return {"queries": ["dental ai funding 2026", "dental software acquisition"]}
        return read
    monkeypatch.setattr(signals, "complete_json", fake)

    async def fake_many(queries, n=5):
        return results
    monkeypatch.setattr(signals, "search_many", fake_many)
    monkeypatch.setattr(signals, "has_search", lambda: bool(results))


RESULTS = [FakeResult("ToothCo raises", "https://techcrunch.com/toothco"),
           FakeResult("MolarSoft shuts", "https://news.example/molarsoft")]


# ---------- the rule that matters most ----------

def test_an_event_with_no_source_is_discarded_entirely(monkeypatch):
    """An uncited event is a recollection, not news. Unlike a market figure, the
    event itself is worthless without provenance, so the whole item goes."""
    _stub(monkeypatch, RESULTS)
    out = run(signals.build(PROFILE, []))

    names = [s.who for s in out.signals]
    assert "ToothCo" in names and "MolarSoft" in names
    assert "GhostDental" not in names, "an uncited event reached the report"
    assert all(s.sources for s in out.signals)


def test_bad_news_is_reported_alongside_good(monkeypatch):
    """A model left alone reports raises and omits closures. The closure is the
    more useful signal to a founder."""
    _stub(monkeypatch, RESULTS)
    out = run(signals.build(PROFILE, []))
    assert any(s.kind == "shutdown" for s in out.signals)


def test_without_search_it_refuses_to_summarise_from_memory(monkeypatch):
    """The failure mode this agent exists to prevent: a confident, stale summary."""
    _stub(monkeypatch, [])
    out = run(signals.build(PROFILE, []))

    assert out.researched is False
    assert out.signals == [], "no event may be reported without having searched"
    assert out.heat == "unknown", "a heat reading without evidence is a guess"
    assert "out of date" in out.summary
    assert out.whatThisMeans, "it should still tell them what to do about it"


def test_a_dead_search_provider_behaves_like_no_search(monkeypatch):
    async def boom(queries, n=5):
        raise RuntimeError("provider down")
    _stub(monkeypatch, RESULTS)
    monkeypatch.setattr(signals, "search_many", boom)
    monkeypatch.setattr(signals, "has_search", lambda: True)

    out = run(signals.build(PROFILE, []))
    assert out.researched is False and out.signals == []


# ---------- recency ----------

def test_the_report_records_when_it_searched(monkeypatch):
    """"Current" decays. A founder reading this in three months needs the date."""
    _stub(monkeypatch, RESULTS)
    out = run(signals.build(PROFILE, []))
    assert out.searchedAt, "no search date recorded"


def test_an_undated_event_is_kept_but_left_undated(monkeypatch):
    undated = {**READ, "signals": [
        {"kind": "funding", "headline": "Someone raised money", "who": "X",
         "amount": "", "date": "", "soWhat": "s", "citations": [1]}]}
    _stub(monkeypatch, RESULTS, read=undated)
    out = run(signals.build(PROFILE, []))
    assert len(out.signals) == 1
    assert out.signals[0].date == "", "a missing date must not be invented"


# ---------- shape ----------

def test_finding_nothing_is_itself_reported_honestly(monkeypatch):
    empty = {"summary": "", "heat": "quiet", "signals": [],
             "whatThisMeans": "", "nothingFoundOn": []}
    _stub(monkeypatch, RESULTS, read=empty)
    out = run(signals.build(PROFILE, []))

    assert out.signals == []
    assert "cuts both ways" in out.summary, \
        "nothing found should be framed as a real finding, not padding"


def test_an_invented_heat_value_is_not_trusted(monkeypatch):
    _stub(monkeypatch, RESULTS, read={**READ, "heat": "white hot"})
    out = run(signals.build(PROFILE, []))
    assert out.heat in signals.HEAT


def test_an_unknown_event_kind_falls_back_safely(monkeypatch):
    odd = {**READ, "signals": [
        {"kind": "merger-ish", "headline": "Something happened", "who": "Y",
         "soWhat": "s", "citations": [1]}]}
    _stub(monkeypatch, RESULTS, read=odd)
    out = run(signals.build(PROFILE, []))
    assert out.signals[0].kind == "other"


def test_a_broken_model_response_does_not_lose_the_section(monkeypatch):
    async def broken(prompt, **kw):
        if "web search queries" in prompt:
            return {"queries": ["a"]}
        return None
    monkeypatch.setattr(signals, "complete_json", broken)

    async def fake_many(queries, n=5):
        return RESULTS
    monkeypatch.setattr(signals, "search_many", fake_many)
    monkeypatch.setattr(signals, "has_search", lambda: True)

    out = run(signals.build(PROFILE, []))
    assert out.researched is True
    assert out.summary, "the section must still say something"
