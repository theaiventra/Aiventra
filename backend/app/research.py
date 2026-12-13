"""
Web research. Provider-agnostic, same shape as model_client.

Exists so the competitor pipeline can ground its claims in pages that actually
exist. Without it the model would invent plausible companies and prices, which
would break the one guarantee this product makes: nothing in the report is made
up. If no search key is configured, callers get an empty result and must degrade
honestly rather than filling the gap from memory.
"""
import asyncio
import logging
import re
from typing import Optional

import httpx

from .config import get_settings

log = logging.getLogger("aiventra.research")


class SearchResult:
    __slots__ = ("title", "url", "snippet")

    def __init__(self, title: str, url: str, snippet: str):
        self.title = title.strip()
        self.url = url.strip()
        self.snippet = snippet.strip()

    def as_dict(self) -> dict:
        return {"title": self.title, "url": self.url, "snippet": self.snippet}

    def __repr__(self) -> str:  # pragma: no cover - debugging only
        return f"SearchResult({self.url!r})"


class _Retryable(Exception):
    """This provider failed; try the next one."""


async def _tavily(query: str, n: int) -> list[SearchResult]:
    s = get_settings()
    if not s.tavily_key:
        raise _Retryable("no tavily key")
    async with httpx.AsyncClient(timeout=25.0) as c:
        r = await c.post(
            "https://api.tavily.com/search",
            json={
                "api_key": s.tavily_key, "query": query,
                "max_results": n, "search_depth": "basic",
                "include_answer": False,
            },
        )
    if r.status_code >= 400:
        raise _Retryable(f"tavily {r.status_code}: {r.text[:160]}")
    return [
        SearchResult(x.get("title", ""), x.get("url", ""), x.get("content", ""))
        for x in r.json().get("results", []) if x.get("url")
    ]


async def _brave(query: str, n: int) -> list[SearchResult]:
    s = get_settings()
    if not s.brave_key:
        raise _Retryable("no brave key")
    async with httpx.AsyncClient(timeout=25.0) as c:
        r = await c.get(
            "https://api.search.brave.com/res/v1/web/search",
            params={"q": query, "count": n},
            headers={"X-Subscription-Token": s.brave_key, "Accept": "application/json"},
        )
    if r.status_code >= 400:
        raise _Retryable(f"brave {r.status_code}: {r.text[:160]}")
    return [
        SearchResult(x.get("title", ""), x.get("url", ""), x.get("description", ""))
        for x in r.json().get("web", {}).get("results", []) if x.get("url")
    ]


async def _serper(query: str, n: int) -> list[SearchResult]:
    s = get_settings()
    if not s.serper_key:
        raise _Retryable("no serper key")
    async with httpx.AsyncClient(timeout=25.0) as c:
        r = await c.post(
            "https://google.serper.dev/search",
            json={"q": query, "num": n},
            headers={"X-API-KEY": s.serper_key, "Content-Type": "application/json"},
        )
    if r.status_code >= 400:
        raise _Retryable(f"serper {r.status_code}: {r.text[:160]}")
    return [
        SearchResult(x.get("title", ""), x.get("link", ""), x.get("snippet", ""))
        for x in r.json().get("organic", []) if x.get("link")
    ]


_PROVIDERS = {"tavily": _tavily, "brave": _brave, "serper": _serper}


def has_search() -> bool:
    s = get_settings()
    return bool(s.tavily_key or s.brave_key or s.serper_key)


async def search(query: str, n: int = 6) -> list[SearchResult]:
    """One query. Returns [] rather than raising, so a failed search degrades
    the report honestly instead of taking the whole request down."""
    if not has_search():
        return []
    s = get_settings()
    last: Optional[Exception] = None
    for name in s.search_chain:
        fn = _PROVIDERS.get(name)
        if fn is None:
            continue
        try:
            found = await fn(query, n)
            if found:
                return found
            # Empty results are not a reason to skip the remaining providers.
        except (_Retryable, httpx.TimeoutException, httpx.HTTPError) as e:
            log.warning("search provider %s failed: %s", name, e)
            last = e
    log.warning("all search providers failed for %r: %s", query[:60], last)
    return []


async def search_many(queries: list[str], n: int = 5) -> list[SearchResult]:
    """Several queries at once, de-duplicated by URL. Independent lookups, so
    they run concurrently — sequential search is the slowest part of a report."""
    if not queries or not has_search():
        return []
    batches = await asyncio.gather(*(search(q, n) for q in queries), return_exceptions=True)
    seen: set[str] = set()
    out: list[SearchResult] = []
    for b in batches:
        if isinstance(b, BaseException):
            continue
        for r in b:
            key = r.url.rstrip("/").lower()
            if key in seen:
                continue
            seen.add(key)
            out.append(r)
    return out


def cited_results(citations, results):
    """Only accept indices from the search excerpts actually shown to the model."""
    if not isinstance(citations, list):
        return []
    seen = set()
    selected = []
    for value in citations:
        if isinstance(value, bool):
            continue
        if isinstance(value, int):
            i = value - 1
        elif isinstance(value, str) and value.isdigit():
            i = int(value) - 1
        else:
            continue
        if 0 <= i < min(18, len(results)) and i not in seen:
            r = results[i]
            if not r.url.lower().startswith(("https://", "http://")):
                continue
            seen.add(i)
            selected.append(r)
    return selected


def excerpt_contains(value, citations, results) -> bool:
    """Conservative literal support for prices, dates and market figures.
    A link alone is not proof that the excerpt contains a claimed value."""
    value = " ".join(str(value or "").lower().split())
    if not value:
        return False
    pattern = r"(?<!\w)" + re.escape(value) + r"(?!\w)"
    return any(re.search(pattern, " ".join((r.title + " " + r.snippet[:400]).lower().split()))
               for r in cited_results(citations, results))


def as_context(results: list[SearchResult], limit: int = 18) -> str:
    """Search results formatted for a prompt, numbered so the model can cite
    them by index. Anything not traceable to one of these is not evidence."""
    lines = []
    for i, r in enumerate(results[:limit], start=1):
        lines.append(f"[{i}] {r.title}\n    {r.url}\n    {r.snippet[:400]}")
    return "\n".join(lines) if lines else "(no search results available)"
