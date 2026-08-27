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
"""


def _tone_colour(score: float) -> str:
    return "#059669" if score >= 7.5 else "#d97706" if score >= 5.5 else "#e11d48"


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

    e = escape
    chips = "".join(
        f'<div class="chip"><div class="l">{e(s.label)}</div>'
        f'<div class="v" style="color:{_tone_colour(s.score)}">{s.score:.1f}</div></div>'
        for s in report.scores
    )
    market = "".join(
        f'<div class="finding"><span class="l">{e(m.label)} — {e(m.metric)}</span><br>{e(m.headline)} {e(m.body)}</div>'
        for m in report.market
    )
    swot = "".join(
        f"<h3>{title}</h3><ul>" + "".join(f"<li>{e(x)}</li>" for x in items) + "</ul>"
        for title, items in [
            ("Strengths", report.swot.strengths), ("Weaknesses", report.swot.weaknesses),
            ("Opportunities", report.swot.opportunities), ("Threats", report.swot.threats),
        ] if items
    )
    html = f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>
<h1>{e(report.profile.name)}</h1>
<div class="sub">{e(report.profile.oneLiner)}<br>Investor readiness report &middot; {e(report.createdAt)}</div>
<p><span class="overall" style="color:{_tone_colour(report.overall)}">{report.overall:.1f}</span>
<span style="color:#64748b"> / 10 overall</span></p>
<h2>Executive summary</h2><p>{e(report.headline)}</p>
<h3>Biggest strengths</h3><ul>{''.join(f'<li>{e(x)}</li>' for x in report.executive.strengths)}</ul>
<h3>Biggest risks</h3><ul>{''.join(f'<li>{e(x)}</li>' for x in report.executive.risks)}</ul>
<h3>Immediate next steps</h3><ul>{''.join(f'<li>{e(x)}</li>' for x in report.executive.nextSteps)}</ul>
<h2>Scores</h2><div class="grid">{chips}</div>
<h2>Market</h2>{market}
<h2>Risks</h2>
{''.join(f'<div class="risk"><strong>[{r.severity.upper()}] {e(r.title)}</strong><br>{e(r.description)}<br><em>Mitigation:</em> {e(r.mitigation)}</div>' for r in report.risks)}
<h2>SWOT</h2>{swot}
<h2>Investor perspective</h2><p><strong>{e(report.investor.wouldInvest.replace("-", " ").title())}</strong></p><p>{e(report.investor.verdict)}</p>
<p><strong>Recommendation:</strong> {e(report.investor.recommendation)}</p>
<h2>90-day roadmap</h2>
{''.join(f'<div class="rec"><strong>{e(m.week)} — {e(m.title)}</strong> ({e(m.priority)})<br>{e(m.body)}</div>' for m in report.roadmap)}
<h2>Questions to prepare for</h2>
<ol class="q">{''.join(f'<li>{e(q.question)}</li>' for q in report.questions)}</ol>
</body></html>"""
    return HTML(string=html).write_pdf()
