"""
Report to PDF via WeasyPrint.

Engineering rule 6: no headless browser. Chromium was OOM-killed on a 512MB
instance and an OOM kill is not a catchable exception. WeasyPrint fits.
Engineering rule 1: this renders whatever the request body contains. It never
reads per-user state from disk.
"""
from html import escape

from .models import Report

CSS = """
@page { size: A4; margin: 18mm 16mm;
  @bottom-center { content: counter(page); font-size: 8pt; color: #94a3b8; } }
body { font-family: "Liberation Sans", Arial, sans-serif; font-size: 10pt; color: #0f172a; line-height: 1.5; }
h1 { font-size: 20pt; margin: 0 0 2pt; }
h3 { font-size: 10.5pt; margin: 10pt 0 3pt; }
h2 { font-size: 12pt; margin: 18pt 0 6pt; color: #1e293b; border-bottom: 1pt solid #cbd5e1; padding-bottom: 3pt; page-break-after: avoid; }
.sub { color: #64748b; font-size: 9pt; margin-bottom: 12pt; }
.overall { font-size: 32pt; font-weight: bold; }
.grid { display: flex; flex-wrap: wrap; gap: 6pt; margin: 8pt 0; }
.chip { border: 0.5pt solid #cbd5e1; border-radius: 4pt; padding: 5pt 8pt; width: 30%; }
.chip .l { font-size: 8pt; color: #64748b; }
.chip .v { font-size: 13pt; font-weight: bold; }
li { margin-bottom: 4pt; }
.risk { border-left: 2.5pt solid #e11d48; padding-left: 8pt; margin-bottom: 8pt; page-break-inside: avoid; }
.rec { border-left: 2.5pt solid #4f46e5; padding-left: 8pt; margin-bottom: 8pt; page-break-inside: avoid; }
.finding { margin-bottom: 6pt; }
.finding .l { font-weight: bold; font-size: 9.5pt; }
ol.q li { margin-bottom: 3pt; }
.note { font-size: 8.5pt; color: #64748b; border-left: 2pt solid #cbd5e1; padding-left: 6pt; margin: 6pt 0 8pt; }
table.comp { width: 100%; border-collapse: collapse; font-size: 8.5pt; margin-top: 4pt; }
table.comp th { text-align: left; border-bottom: 1pt solid #cbd5e1; padding: 3pt 5pt 3pt 0; font-size: 8pt;
  color: #64748b; text-transform: uppercase; letter-spacing: 0.04em; }
table.comp td { vertical-align: top; border-bottom: 0.5pt solid #e2e8f0; padding: 5pt 5pt 5pt 0; }
table.comp tr { page-break-inside: avoid; }
.t { font-size: 8pt; color: #94a3b8; }
.quote { font-style: italic; color: #334155; border-left: 2pt solid #cbd5e1; padding-left: 8pt; margin: 4pt 0 8pt; }
.sev { font-size: 8pt; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em; }
.cat { font-size: 8pt; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.04em; }
"""


_KIND = {"direct": "direct: does the same thing", "indirect": "indirect: solves it differently",
         "substitute": "substitute: what they use instead"}
_KIND_ORDER = {"direct": 0, "indirect": 1, "substitute": 2}

# The order risks are grouped in, and the heading each group gets.
_RISK_GROUPS = [("business", "Business risks"), ("technical", "Technical risks"),
                ("market", "Market risks"), ("execution", "Execution risks")]
_SEV_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3}


def _tone_colour(score: float) -> str:
    return "#059669" if score >= 7.5 else "#d97706" if score >= 5.5 else "#e11d48"


def _ul(items, tag: str = "ul") -> str:
    items = [x for x in (items or []) if x]
    if not items:
        return ""
    return f"<{tag}>" + "".join(f"<li>{escape(x)}</li>" for x in items) + f"</{tag}>"


def _finding(label: str, body: str, level: str = "") -> str:
    """One labelled paragraph. Returns nothing when there is nothing to say, so a
    report saved before a field existed does not print an empty heading."""
    if not (body or level):
        return ""
    head = escape(label) + (f" — {escape(level)}" if level else "")
    return f'<div class="finding"><span class="l">{head}</span><br>{escape(body)}</div>'


def _section(title: str, inner: str) -> str:
    return f"<h2>{escape(title)}</h2>{inner}" if inner else ""


def _sub(title: str, inner: str) -> str:
    return f"<h3>{escape(title)}</h3>{inner}" if inner else ""


def build_html(report: Report) -> str:
    """The whole report as one HTML document.

    Kept apart from render() so the content can be checked without WeasyPrint,
    which a stock Windows machine cannot load."""
    e = escape
    ex = report.executive

    actions = "".join(
        f'<div class="rec"><strong>Priority {i}</strong><br>{e(x)}</div>'
        for i, x in enumerate([x for x in ex.nextSteps if x], 1)
    )
    summary = (
        f"<h2>Executive summary</h2><p>{e(report.headline)}</p>"
        + _sub("Top strengths", _ul(ex.strengths, "ol"))
        + _sub("Top weaknesses", _ul(ex.weaknesses, "ol"))
        + _sub("Critical risks", _ul(ex.risks))
        + _sub("Recommended actions, in priority order", actions)
    )

    chips = "".join(
        f'<div class="chip"><div class="l">{e(s.label)}</div>'
        f'<div class="v" style="color:{_tone_colour(s.score)}">{s.score:.1f}</div></div>'
        for s in report.scores
    )

    pv = report.problem
    problem = _section("Problem validation", (
        (f'<div class="quote">&ldquo;{e(pv.statement)}&rdquo;</div>' if pv.statement else "")
        + _finding("Pain level", pv.urgency.body, pv.urgency.level)
        + _finding("Frequency", pv.frequency.body, pv.frequency.level)
        + _finding("Evidence the problem is real", pv.evidenceStrength.body, pv.evidenceStrength.level)
        + _sub("Existing alternatives", "".join(_finding(a.name, a.body) for a in pv.alternatives))
        + _sub("What to do", _ul(pv.recommendations, "ol"))
    ))

    market = "".join(
        f'<div class="finding"><span class="l">{e(m.label)}'
        + (f" — {e(m.metric)}" if m.metric else "")
        + f"</span><br>{e(m.headline)} {e(m.body)}</div>"
        for m in report.market
    )
    swot = "".join(
        f"<h3>{title}</h3><ul>" + "".join(f"<li>{e(x)}</li>" for x in items) + "</ul>"
        for title, items in [
            ("Strengths", report.swot.strengths), ("Weaknesses", report.swot.weaknesses),
            ("Opportunities", report.swot.opportunities), ("Threats", report.swot.threats),
        ] if items
    )
    ci = report.competitive
    # Direct competitors first, then indirect, then what people use instead.
    ordered = sorted(report.competitors, key=lambda c: _KIND_ORDER.get(c.type, 3))
    comp_rows = "".join(
        f'<tr><td><strong>{e(c.name)}</strong><br><span class="t">{_KIND[c.type]}'
        + ("" if not c.verified else " &middot; checked")
        + f'</span></td><td>{e(c.whatItDoes or c.position)}</td>'
        + f'<td>{e(c.pricing) or "&mdash;"}</td><td>{e(c.weaknesses) or "&mdash;"}</td>'
        + f'<td>{e(c.differentiation or c.opportunity)}</td></tr>'
        for c in ordered
    )
    cp = report.competitivePosition
    position = (_sub("Your competitive advantages", _ul(cp.advantages))
                + _sub("Where the competition is stronger", _ul(cp.weaknesses)))
    competition = ""
    if comp_rows:
        note = ("Rows marked &ldquo;checked&rdquo; were found on the web and are listed under Sources. "
                "The rest come from the model's general knowledge &mdash; verify before quoting."
                if ci.researched else
                "Web research was off when this was generated. These names come from the model's "
                "general knowledge, not from pages that were looked up. Check each one yourself.")
        competition = (
            "<h2>Competition</h2>"
            + (f"<p>{e(ci.summary)}</p>" if ci.summary else "")
            + f'<p class="note">{note}</p>'
            + '<table class="comp"><thead><tr><th>Who</th><th>What they do</th><th>Price</th>'
            + "<th>Where they are weak</th><th>Your edge</th></tr></thead><tbody>"
            + comp_rows + "</tbody></table>"
            + position
        )
    elif position:
        competition = "<h2>Competition</h2>" + position

    edge = ""
    if ci.positioning or ci.gaps or ci.differentiation:
        edge = "<h2>Where you can win</h2>"
        if ci.positioning:
            edge += f'<div class="rec"><strong>The line to use:</strong> &ldquo;{e(ci.positioning)}&rdquo;</div>'
        if ci.gaps:
            edge += "<h3>What the market is not doing</h3>" + "".join(
                f'<div class="finding"><span class="l">{e(g.gap)}'
                f' ({"seen in the research" if g.confidence == "observed" else "our reading"})</span>'
                f"<br>{e(g.evidence)} {e(g.opportunity)}</div>" for g in ci.gaps)
        if ci.differentiation:
            edge += "<h3>Ways you could stand out</h3>" + "".join(
                f'<div class="rec"><strong>{e(d.area)}</strong> ({e(d.difficulty)} to do &middot; '
                f'{e(d.impact)} impact)<br>Everyone else: {e(d.marketDoesToday)}<br>'
                f"You could: {e(d.yourOpportunity)}<br>How: {e(d.howToDoIt)}</div>"
                for d in ci.differentiation)
        if ci.doNotCopy:
            edge += "<h3>Do not copy these</h3><ul>" + "".join(
                f"<li>{e(x)}</li>" for x in ci.doNotCopy) + "</ul>"

    bm = report.businessModel
    business = _section("Business model", (
        _finding("Revenue model", bm.revenue) + _finding("Pricing", bm.pricing)
        + _finding("Margins", bm.margins) + _finding("Scalability", bm.scalability)
        + _finding("Recurring revenue", bm.recurring)
        + _sub("Risks to the model", _ul(bm.risks))
        + _sub("What to do", _ul(bm.recommendations, "ol"))
    ))

    g = report.gtm
    gtm = _section("Go-to-market", (
        _finding("Customer acquisition", g.acquisition)
        + _finding("Distribution", g.distribution)
        + _finding("Sales", g.sales) + _finding("Marketing", g.marketing)
        + _finding("Early adopters", g.earlyAdopters)
        + _sub("Channels", "".join(_finding(ch.name, ch.body) for ch in g.channels))
        + _sub("Marketing risks", _ul(g.marketingRisks))
        + _sub("What to do", _ul(g.recommendations, "ol"))
    ))

    def risk_block(r) -> str:
        return (f'<div class="risk"><strong>{e(r.title)}</strong> '
                f'<span class="sev">{e(r.severity)}</span><br>{e(r.description)}'
                + (f"<br><em>Why it matters:</em> {e(r.whyItMatters)}" if r.whyItMatters else "")
                + (f"<br><em>Mitigation:</em> {e(r.mitigation)}" if r.mitigation else "")
                + "</div>")

    risks = ""
    for key, title in _RISK_GROUPS:
        group = sorted((r for r in report.risks if r.category == key),
                       key=lambda r: _SEV_ORDER.get(r.severity, 4))
        risks += _sub(title, "".join(risk_block(r) for r in group))
    risks = _section("Risks", risks)

    questions = ""
    if report.questions:
        questions = _section(
            f"Suggested investor questions ({len(report.questions)})",
            '<ol class="q">' + "".join(
                f'<li>{e(q.question)} <span class="cat">{e(q.category)}</span></li>'
                for q in report.questions) + "</ol>")

    roadmap = _section("90-day roadmap", "".join(
        f'<div class="rec"><strong>{e(m.week)} — {e(m.title)}</strong> ({e(m.priority)})<br>{e(m.body)}</div>'
        for m in report.roadmap))

    sources = ""
    if ci.sources:
        sources = "<h2>Sources</h2><ol class=\"q\">" + "".join(
            f'<li>{e(s.title or s.url)}<br><span class="t">{e(s.url)}</span></li>'
            for s in ci.sources) + "</ol>"

    return f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>
<h1>{e(report.profile.name)}</h1>
<div class="sub">{e(report.profile.oneLiner)}<br>Investor readiness report &middot; {e(report.createdAt)}</div>
<p><span class="overall" style="color:{_tone_colour(report.overall)}">{report.overall:.1f}</span>
<span style="color:#64748b"> / 10 overall</span></p>
{summary}
<h2>Readiness scores</h2><div class="grid">{chips}</div>
{problem}
{_section("Market", market)}
{competition}
{edge}
{business}
{gtm}
{risks}
{_section("SWOT", swot)}
<h2>Investor perspective</h2><p><strong>{e(report.investor.wouldInvest.replace("-", " ").title())}</strong></p><p>{e(report.investor.verdict)}</p>
<p><strong>Recommendation:</strong> {e(report.investor.recommendation)}</p>
{roadmap}
{questions}
{sources}
</body></html>"""


def render(report: Report) -> bytes:
    # Imported lazily: WeasyPrint needs the GTK runtime on Windows. A missing
    # GTK must break only PDF export, never server startup.
    try:
        from weasyprint import HTML
    except (ImportError, OSError) as e:  # OSError = GTK libs absent
        raise RuntimeError(
            "WeasyPrint could not load. On Windows install the GTK runtime, or just skip "
            "PDF export locally — everything else works without it."
        ) from e
    return HTML(string=build_html(report)).write_pdf()
