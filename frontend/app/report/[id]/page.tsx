"use client";
import { ArrowRight, Mic } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { HelpPanel } from "@/components/Term";
import { Dial, Radar } from "@/components/report/charts";
import { Meta, Section } from "@/components/report/primitives";
import {
  Checklist, Competition, Decisions, Edge, Executive, ExportBar, Gtm, Investor, Live,
  Market,
  MarketResearch, Model,
  Problem, Questions, Risks, Roadmap, Scores, SwotGrid,
} from "@/components/report/sections";
import { Button, Chip, Divider, Label, Logo, TONE, cn, toneForScore } from "@/components/ui";
import { api, loadReport, loadSession } from "@/lib/api";
import { FULL_REPORT } from "@/lib/report-mock";
import type { FullReport } from "@/lib/report-types";

const NAV: [string, string][] = [
  ["decisions", "What to do now"], ["summary", "Summary"], ["scores", "Scores"], ["problem", "The problem"], ["market", "Market"],
  ["competition", "Competition"], ["live", "This space now"], ["edge", "Where you can win"], ["model", "Making money"], ["gtm", "Reaching customers"], ["risks", "Risks"],
  ["swot", "SWOT"], ["investor", "Investor view"], ["questions", "Questions"],
  ["roadmap", "Roadmap"], ["actions", "Actions"],
];

const EMPTY_PLAN = {
  oneThing: "", thisWeek: [], customerQuestions: [],
  biggestRisk: { risk: "", whyFatal: "", killCondition: "", cheapestTest: "" },
  pivots: [], pivotNote: "", milestones: [],
  readyToRaise: "not_yet" as const, raiseNote: "", applyTo: [],
};

const EMPTY_LIVE = {
  researched: false, searchedAt: "", heat: "unknown" as const, summary: "",
  signals: [], whatThisMeans: "", nothingFoundOn: [], sources: [],
};

const EMPTY_MARKET = {
  researched: false, summary: "", founderEstimate: "", verdict: "no_estimate" as const,
  gap: "", whatToCount: "", findings: [], notFound: [], sources: [],
};

const EMPTY_EDGE = {
  researched: false, summary: "", competitors: [], gaps: [],
  differentiation: [], positioning: "", doNotCopy: [], sources: [],
};

const STAGE = { idea: "Just an idea", mvp: "Something built", revenue: "People paying" } as const;

export default function Report({ params }: { params: { id: string } }) {
  const [report, setReport] = useState<FullReport>(FULL_REPORT);
  const [isSample, setIsSample] = useState(true);
  const [active, setActive] = useState("summary");

  useEffect(() => {
    const s = loadSession().report as FullReport | undefined;
    const real = s?.id === params.id ? s : (loadReport(params.id) as FullReport | null);
    if (real?.scores?.length) { setReport(real); setIsSample(false); }
  }, [params.id]);

  useEffect(() => {
    const obs = new IntersectionObserver(
      (es) => {
        const vis = es.filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: "-80px 0px -72% 0px" }
    );
    NAV.forEach(([id]) => { const el = document.getElementById(id); if (el) obs.observe(el); });
    return () => obs.disconnect();
  }, []);

  async function downloadPdf() {
    if (isSample) { window.print(); return; }
    try {
      const res = await api.reportPdf(report as never);
      if (!res.ok) { window.print(); return; }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url; a.download = `${report.profile.name}-readiness-report.pdf`; a.click();
      URL.revokeObjectURL(url);
    } catch { window.print(); }
  }

  const tone = toneForScore(report.overall);
  const verdict = report.overall >= 7 ? "Investor ready" : report.overall >= 5 ? "Not ready yet" : "Significant gaps";

  return (
    <div className="min-h-screen">
      <header className="no-print sticky top-0 z-40 border-b border-ink-200 bg-ink-50/85 backdrop-blur-md dark:border-ink-800 dark:bg-ink-950/85">
        <div className="mx-auto flex h-14 max-w-app items-center justify-between px-6">
          <Link href="/" aria-label="Aiventra home"><Logo size={22} /></Link>
          <div className="flex items-center gap-2">
            <Link href={`/pitch/${params.id}`} className="hidden sm:block">
              <Button size="sm" icon={<Mic size={13} />}>Take the mock pitch</Button>
            </Link>
            {/* The report is the most jargon-dense screen in the product and was
                the one screen with no way to look a word up. */}
            <HelpPanel />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-app px-6">
        {/* masthead */}
        <section className="py-12">
          <div className="flex flex-wrap items-center gap-2">
            <Label>Investor readiness report</Label>
            {isSample && <Chip tone="caution">Sample</Chip>}
          </div>

          <div className="mt-5 flex flex-col gap-10 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1">
              <h1 className="text-display font-medium text-ink-900 dark:text-ink-50">{report.profile.name}</h1>
              <p className="measure mt-3 text-base text-ink-600 dark:text-ink-400">{report.profile.oneLiner}</p>
              <p className="measure mt-6 border-l-2 border-ink-900 pl-4 text-base leading-relaxed text-ink-800 dark:border-ink-100 dark:text-ink-200">
                {report.headline}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-6">
              <Dial value={report.overall} />
              <div>
                <p className={cn("text-h3 font-medium", TONE[tone].text)}>{verdict}</p>
                <p className="mt-1 text-sm text-ink-500">Overall readiness</p>
              </div>
            </div>
          </div>

          <Divider className="my-8" />

          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="flex flex-wrap gap-x-12 gap-y-4">
              <Meta label="Founder" value={report.founder || "—"} />
              <Meta label="Industry" value={report.profile.industry || "—"} />
              <Meta label="Stage" value={STAGE[report.profile.stage]} />
              <Meta label="Generated" value={report.createdAt} />
            </div>
            <ExportBar onPdf={downloadPdf} summary={report.headline} />
          </div>
        </section>

        <div className="flex gap-12 pb-24">
          <nav className="no-print sticky top-24 hidden h-fit w-[150px] shrink-0 xl:block" aria-label="Sections">
            <ul className="space-y-px border-l border-ink-200 dark:border-ink-800">
              {NAV.map(([id, label]) => (
                <li key={id}>
                  <a href={`#${id}`}
                    className={cn(
                      "-ml-px block border-l py-1.5 pl-3 text-sm transition-colors",
                      active === id
                        ? "border-l-ink-900 text-ink-900 dark:border-l-ink-100 dark:text-ink-100"
                        : "border-l-transparent text-ink-400 hover:text-ink-700 dark:hover:text-ink-300"
                    )}>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <main className="min-w-0 flex-1 space-y-14">
            <Section id="decisions" number="01" title="What to do now"
              subtitle="Decisions, not observations. The analysis behind them follows.">
              <Decisions data={report.plan ?? EMPTY_PLAN} />
            </Section>

            <Section id="summary" number="02" title="Executive summary"
              subtitle="Strengths, weaknesses, the risks that could stop this, and what to do about them.">
              <Executive data={report.executive} />
            </Section>

            <Section id="scores" number="03" title="Ready for investors?"
              subtitle={`${report.scores.length} categories, each scored out of 10. Expand any score for the reasoning behind it.`}>
              <div className="grid gap-12 lg:grid-cols-[1fr_360px]">
                <Scores scores={report.scores} />
                <div className="lg:pt-1"><Radar scores={report.scores} /></div>
              </div>
            </Section>

            <Section id="problem" number="04" title="Is the problem real?"
              subtitle="Whether the problem is real, urgent, frequent and evidenced.">
              <Problem data={report.problem} />
            </Section>

            <Section id="market" number="05" title="Market"
              subtitle="Your own estimate, next to what is actually published.">
              <MarketResearch data={report.marketResearch ?? EMPTY_MARKET} />
              <div className="mt-12">
                <Market cards={report.market} />
              </div>
            </Section>

            <Section id="competition" number="06" title="Competition"
              subtitle="Everything a customer could use instead, including the free options and doing nothing.">
              <Competition rows={report.competitors} intel={report.competitive}
                position={report.competitivePosition} />
            </Section>

            <Section id="live" number="07" title="This space right now"
              subtitle="Funding, acquisitions and closures in your market, with dates and sources.">
              <Live data={report.live ?? EMPTY_LIVE} />
            </Section>

            <Section id="edge" number="08" title="Where you can win"
              subtitle="The openings the competition leaves you, and what to do with them.">
              <Edge data={report.competitive ?? EMPTY_EDGE} />
            </Section>

            <Section id="model" number="09" title="How it makes money"
              subtitle="The business model: revenue, pricing and whether it scales.">
              <Model data={report.businessModel} />
            </Section>

            <Section id="gtm" number="10" title="Reaching customers"
              subtitle="Go-to-market: winning customers, getting the product to them, and what could go wrong.">
              <Gtm data={report.gtm} />
            </Section>

            <Section id="risks" number="11" title="Risks"
              subtitle="Business, technical, market and execution risks, each with why it matters and how to defuse it.">
              <Risks risks={report.risks} />
            </Section>

            <Section id="swot" number="12" title="Strengths and weaknesses">
              <SwotGrid data={report.swot} />
            </Section>

            <Section id="investor" number="13" title="Investor perspective"
              subtitle="Written as a seed partner would write it after the meeting.">
              <Investor data={report.investor} />
            </Section>

            <Section id="questions" number="14" title="Questions to prepare for"
              subtitle={`The ${report.questions.length} toughest questions an investor is likely to ask, hardest first.`}>
              <Questions items={report.questions} />
            </Section>

            <Section id="roadmap" number="15" title="90-day roadmap"
              subtitle="Sequenced so the cheapest disconfirming test comes first.">
              <Roadmap items={report.roadmap} />
            </Section>

            <Section id="actions" number="16" title="Action checklist" ai={false}
              subtitle="Tick these off as you go.">
              <Checklist items={report.checklist} />
            </Section>

            <div className="no-print rounded-lg border border-ink-300 bg-white p-7 dark:border-ink-700 dark:bg-ink-950">
              <Label>Next</Label>
              <p className="mt-3 text-h2 text-ink-900 dark:text-ink-50">
                Now defend it out loud.
              </p>
              <p className="measure mt-2 text-sm leading-relaxed text-ink-600 dark:text-ink-400">
                A spoken mock pitch, built from this report. The investor opens by asking you to
                pitch, then spends the meeting on{" "}
                {[...report.scores].sort((a, b) => a.score - b.score).slice(0, 3)
                  .map((s) => s.label.toLowerCase()).join(", ")}{" "}
                — your three weakest scores. About ten minutes, then you get scored on how you
                handled it.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Link href={`/pitch/${params.id}`}>
                  <Button size="lg" icon={<Mic size={15} />}>Take the AI mock pitch</Button>
                </Link>
                <Link href={`/investor/${params.id}`}>
                  <Button size="lg" variant="secondary" icon={<ArrowRight size={15} />}>Text version</Button>
                </Link>
              </div>
            </div>

            <footer className="border-t border-ink-200 pt-6 text-xs text-ink-400 dark:border-ink-800 dark:text-ink-600">
              Generated {report.createdAt}. Every claim is drawn from your own interview answers.
              Figures you never stated are removed before the report is produced.
            </footer>
          </main>
        </div>
      </div>
    </div>
  );
}
