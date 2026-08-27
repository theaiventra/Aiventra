"use client";
import { Check, CheckCircle2, Copy, Download, Share2 } from "lucide-react";
import { useMemo, useState } from "react";
import type {
  BusinessModel, CategoryScore, ChecklistItem, Competitor, FullReport, GoToMarket,
  InvestorPerspective, InvestorQuestion, MarketCard, ProblemValidation, Risk,
  RoadmapItem, Swot,
} from "@/lib/report-types";
import { Button, ConfidenceMeter, Eyebrow, Progress, TONE, cn, toneForScore } from "@/components/ui";
import { Disclose, SEVERITY } from "./primitives";
import { ScoreBar } from "./charts";

const list = "space-y-2.5";
const bullet = "flex gap-2.5 text-sm leading-relaxed text-stone-600 dark:text-stone-300";

function Dot({ className }: { className: string }) {
  return <span className={cn("mt-[7px] h-1 w-1 shrink-0 rounded-full", className)} />;
}

/* ---------- executive ---------- */
export function Executive({ data }: { data: FullReport["executive"] }) {
  const cols = [
    { t: "Biggest strengths", items: data.strengths, dot: "bg-emerald-600" },
    { t: "Biggest risks", items: data.risks, dot: "bg-rose-600" },
    { t: "Do these first", items: data.nextSteps, dot: "bg-stone-900 dark:bg-stone-100" },
  ];
  return (
    <div className="grid gap-10 md:grid-cols-3 md:gap-8">
      {cols.map((c) => (
        <div key={c.t}>
          <Eyebrow>{c.t}</Eyebrow>
          <ul className={cn(list, "mt-3")}>
            {c.items.map((t, i) => <li key={i} className={bullet}><Dot className={c.dot} />{t}</li>)}
          </ul>
        </div>
      ))}
    </div>
  );
}

/* ---------- scores ---------- */
export function Scores({ scores }: { scores: CategoryScore[] }) {
  return (
    <div className="divide-y divide-stone-200 dark:divide-stone-800">
      {scores.map((s) => (
        <div key={s.key} className="py-4 first:pt-0">
          <Disclose
            summary={
              <div>
                <div className="flex items-baseline gap-4">
                  <span className={cn("num w-8 text-lg font-medium", TONE[toneForScore(s.score)].text)}>
                    {s.score.toFixed(1)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="text-sm font-medium text-stone-900 dark:text-stone-100">{s.label}</span>
                      <ConfidenceMeter level={s.confidence} />
                    </div>
                    <p className="mt-0.5 text-sm text-stone-500 dark:text-stone-400">{s.reason}</p>
                  </div>
                </div>
                <div className="mt-3 pl-12"><ScoreBar score={s.score} /></div>
              </div>
            }
          >
            <div className="measure mt-3 pl-12">
              <p className="text-sm leading-relaxed text-stone-600 dark:text-stone-300">{s.detail}</p>
              {s.evidence && <p className="mt-2 text-xs text-stone-400">Evidence: {s.evidence}</p>}
            </div>
          </Disclose>
        </div>
      ))}
    </div>
  );
}

/* ---------- problem ---------- */
export function Problem({ data }: { data: ProblemValidation }) {
  const blocks = [
    { label: "Urgency", v: data.urgency }, { label: "Frequency", v: data.frequency },
    { label: "Evidence strength", v: data.evidenceStrength },
  ];
  return (
    <div className="space-y-9">
      <blockquote className="measure border-l-2 border-stone-300 pl-4 text-base italic text-stone-700 dark:border-stone-700 dark:text-stone-300">
        &ldquo;{data.statement}&rdquo;
      </blockquote>

      <div className="grid gap-8 sm:grid-cols-3">
        {blocks.map(({ label, v }) => (
          <div key={label}>
            <Eyebrow>{label}</Eyebrow>
            <p className={cn("mt-1.5 text-sm font-medium", TONE[v.tone].text)}>{v.level}</p>
            <p className="mt-2 text-sm leading-relaxed text-stone-600 dark:text-stone-400">{v.body}</p>
          </div>
        ))}
      </div>

      <div>
        <Eyebrow>How founders solve this today</Eyebrow>
        <div className="mt-3 divide-y divide-stone-200 dark:divide-stone-800">
          {data.alternatives.map((a) => (
            <div key={a.name} className="flex gap-3 py-3 first:pt-0">
              <Dot className={TONE[a.tone].dot} />
              <div className="measure">
                <p className="text-sm font-medium text-stone-800 dark:text-stone-200">{a.name}</p>
                <p className="mt-0.5 text-sm text-stone-600 dark:text-stone-400">{a.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <Recommendations items={data.recommendations} />
    </div>
  );
}

export function Recommendations({ items, title = "What to do" }: { items: string[]; title?: string }) {
  return (
    <div>
      <Eyebrow>{title}</Eyebrow>
      <ol className="mt-3 space-y-3">
        {items.map((r, i) => (
          <li key={i} className="flex gap-3 text-sm leading-relaxed text-stone-600 dark:text-stone-300">
            <span className="num shrink-0 text-stone-300 dark:text-stone-700">{String(i + 1).padStart(2, "0")}</span>
            <span className="measure">{r}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ---------- market ---------- */
export function Market({ cards }: { cards: MarketCard[] }) {
  return (
    <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((c) => (
        <div key={c.key}>
          <div className="flex items-center gap-2">
            <Dot className={cn("mt-0", TONE[c.tone].dot)} />
            <Eyebrow>{c.label}</Eyebrow>
          </div>
          {c.metric && <p className={cn("mt-1.5 text-sm font-medium", TONE[c.tone].text)}>{c.metric}</p>}
          <p className="mt-1 text-sm font-medium text-stone-800 dark:text-stone-200">{c.headline}</p>
          <p className="mt-1.5 text-sm leading-relaxed text-stone-600 dark:text-stone-400">{c.body}</p>
        </div>
      ))}
    </div>
  );
}

/* ---------- competition ---------- */
export function Competition({ rows }: { rows: Competitor[] }) {
  const TYPE = { direct: "Direct", indirect: "Indirect", substitute: "Substitute" } as const;
  return (
    <div className="-mx-6 overflow-x-auto px-6">
      <table className="w-full min-w-[820px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-stone-300 dark:border-stone-700">
            {["Competitor", "Position", "Strengths", "Weaknesses", "Your edge", "Opportunity"].map((h) => (
              <th key={h} className="pb-2.5 pr-6 text-micro font-semibold uppercase text-stone-400">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
          {rows.map((c) => (
            <tr key={c.name} className="align-top">
              <td className="py-4 pr-6">
                <p className="font-medium text-stone-900 dark:text-stone-100">{c.name}</p>
                <p className="mt-1 text-xs text-stone-400">{TYPE[c.type]}</p>
                <span className={cn("mt-1.5 inline-block rounded-full px-2 py-0.5 text-xs font-medium", SEVERITY[c.threat].soft)}>
                  {SEVERITY[c.threat].label}
                </span>
              </td>
              <td className="py-4 pr-6 text-stone-600 dark:text-stone-400">{c.position}</td>
              <td className="py-4 pr-6 text-stone-600 dark:text-stone-400">{c.strengths}</td>
              <td className="py-4 pr-6 text-stone-600 dark:text-stone-400">{c.weaknesses}</td>
              <td className="py-4 pr-6 font-medium text-stone-800 dark:text-stone-200">{c.differentiation}</td>
              <td className="py-4 text-stone-600 dark:text-stone-400">{c.opportunity}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- model + gtm ---------- */
function DefList({ rows }: { rows: { label: string; body: string }[] }) {
  return (
    <dl className="divide-y divide-stone-200 dark:divide-stone-800">
      {rows.map((r) => (
        <div key={r.label} className="grid gap-1 py-4 first:pt-0 sm:grid-cols-[180px_1fr] sm:gap-6">
          <dt className="eyebrow pt-0.5">{r.label}</dt>
          <dd className="measure text-sm leading-relaxed text-stone-600 dark:text-stone-300">{r.body}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Model({ data }: { data: BusinessModel }) {
  return (
    <div className="space-y-9">
      <DefList rows={[
        { label: "Revenue", body: data.revenue }, { label: "Pricing", body: data.pricing },
        { label: "Margins", body: data.margins }, { label: "Scalability", body: data.scalability },
        { label: "Recurring revenue", body: data.recurring },
      ]} />
      <div className="grid gap-9 lg:grid-cols-2">
        <div>
          <Eyebrow>Risks</Eyebrow>
          <ul className={cn(list, "mt-3")}>
            {data.risks.map((r, i) => <li key={i} className={bullet}><Dot className="bg-rose-600" />{r}</li>)}
          </ul>
        </div>
        <Recommendations items={data.recommendations} />
      </div>
    </div>
  );
}

export function Gtm({ data }: { data: GoToMarket }) {
  return (
    <div className="space-y-9">
      <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
        {data.channels.map((c) => (
          <div key={c.name}>
            <div className="flex items-center gap-2">
              <Dot className={cn("mt-0", TONE[c.tone].dot)} />
              <p className="text-sm font-medium text-stone-900 dark:text-stone-100">{c.name}</p>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-stone-600 dark:text-stone-400">{c.body}</p>
          </div>
        ))}
      </div>
      <DefList rows={[
        { label: "Customer acquisition", body: data.acquisition }, { label: "Sales", body: data.sales },
        { label: "Marketing", body: data.marketing }, { label: "Early adopters", body: data.earlyAdopters },
      ]} />
      <Recommendations items={data.recommendations} />
    </div>
  );
}

/* ---------- risks ---------- */
export function Risks({ risks }: { risks: Risk[] }) {
  const order: Risk["severity"][] = ["critical", "high", "medium", "low"];
  return (
    <div className="space-y-8">
      {order.map((sev) => {
        const items = risks.filter((r) => r.severity === sev);
        if (!items.length) return null;
        return (
          <div key={sev}>
            <div className="flex items-center gap-2">
              <span className={cn("h-1.5 w-1.5 rounded-full", SEVERITY[sev].dot)} />
              <Eyebrow>{SEVERITY[sev].label} · {items.length}</Eyebrow>
            </div>
            <div className="mt-3 divide-y divide-stone-200 dark:divide-stone-800">
              {items.map((r) => (
                <div key={r.id} className="py-4 first:pt-0">
                  <Disclose
                    summary={
                      <div className="measure">
                        <p className="text-sm font-medium text-stone-900 dark:text-stone-100">{r.title}</p>
                        <p className="mt-1 text-sm leading-relaxed text-stone-600 dark:text-stone-400">{r.description}</p>
                      </div>
                    }
                  >
                    <div className="measure mt-4 space-y-4 border-l border-stone-200 pl-4 dark:border-stone-800">
                      <div>
                        <Eyebrow>Why it matters</Eyebrow>
                        <p className="mt-1 text-sm leading-relaxed text-stone-600 dark:text-stone-300">{r.whyItMatters}</p>
                      </div>
                      <div>
                        <Eyebrow>Mitigation</Eyebrow>
                        <p className="mt-1 text-sm leading-relaxed text-stone-600 dark:text-stone-300">{r.mitigation}</p>
                      </div>
                    </div>
                  </Disclose>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- swot ---------- */
export function SwotGrid({ data }: { data: Swot }) {
  const q = [
    { t: "Strengths", items: data.strengths, dot: "bg-emerald-600", hint: "Internal · helpful" },
    { t: "Weaknesses", items: data.weaknesses, dot: "bg-rose-600", hint: "Internal · harmful" },
    { t: "Opportunities", items: data.opportunities, dot: "bg-emerald-600", hint: "External · helpful" },
    { t: "Threats", items: data.threats, dot: "bg-rose-600", hint: "External · harmful" },
  ];
  return (
    <div className="grid gap-px overflow-hidden rounded-lg border border-stone-200 bg-stone-200 sm:grid-cols-2 dark:border-stone-800 dark:bg-stone-800">
      {q.map((s) => (
        <div key={s.t} className="bg-stone-50 p-5 dark:bg-[#0A0A0B]">
          <div className="flex items-baseline justify-between gap-2">
            <Eyebrow>{s.t}</Eyebrow>
            <span className="text-micro uppercase text-stone-300 dark:text-stone-700">{s.hint}</span>
          </div>
          <ul className={cn(list, "mt-3")}>
            {s.items.map((t, i) => <li key={i} className={bullet}><Dot className={s.dot} />{t}</li>)}
          </ul>
        </div>
      ))}
    </div>
  );
}

/* ---------- investor ---------- */
export function Investor({ data }: { data: InvestorPerspective }) {
  const label = { no: "Would not invest", "not-yet": "Not yet", yes: "Would invest" }[data.wouldInvest];
  const tone = { no: "risk", "not-yet": "caution", yes: "good" }[data.wouldInvest] as "risk" | "caution" | "good";
  return (
    <div className="space-y-9">
      <div>
        <div className="flex items-center gap-3">
          <span className={cn("rounded-full px-2.5 py-0.5 text-sm font-medium", TONE[tone].soft)}>{label}</span>
          <span className="text-sm text-stone-500">on the evidence available today</span>
        </div>
        <p className="measure mt-4 text-base leading-relaxed text-stone-700 dark:text-stone-300">{data.verdict}</p>
      </div>

      <div className="grid gap-9 lg:grid-cols-2">
        <div>
          <Eyebrow>What concerns me</Eyebrow>
          <ul className={cn(list, "mt-3")}>
            {data.concerns.map((c, i) => <li key={i} className={bullet}><Dot className="bg-rose-600" />{c}</li>)}
          </ul>
        </div>
        <div>
          <Eyebrow>Evidence that is missing</Eyebrow>
          <ul className={cn(list, "mt-3")}>
            {data.missingEvidence.map((c, i) => <li key={i} className={bullet}><Dot className="bg-stone-300 dark:bg-stone-700" />{c}</li>)}
          </ul>
        </div>
      </div>

      <div>
        <Eyebrow>Milestones before fundraising</Eyebrow>
        <ol className="mt-3 divide-y divide-stone-200 dark:divide-stone-800">
          {data.milestones.map((m, i) => (
            <li key={m.title} className="flex gap-4 py-4 first:pt-0">
              <span className="num shrink-0 text-stone-300 dark:text-stone-700">{String(i + 1).padStart(2, "0")}</span>
              <div className="measure">
                <p className="text-sm font-medium text-stone-900 dark:text-stone-100">
                  {m.title} <span className="font-normal text-stone-400">· {m.timeframe}</span>
                </p>
                <p className="mt-1 text-sm leading-relaxed text-stone-600 dark:text-stone-400">{m.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="border-l-2 border-stone-900 pl-4 dark:border-stone-100">
        <Eyebrow>Recommendation</Eyebrow>
        <p className="measure mt-2 text-sm leading-relaxed text-stone-700 dark:text-stone-300">{data.recommendation}</p>
      </div>
    </div>
  );
}

/* ---------- questions ---------- */
export function Questions({ items }: { items: InvestorQuestion[] }) {
  return (
    <div className="divide-y divide-stone-200 dark:divide-stone-800">
      {items.map((q, i) => (
        <div key={i} className="py-4 first:pt-0">
          <Disclose
            summary={
              <div className="measure">
                <span className="text-micro uppercase text-stone-400">{q.category}</span>
                <p className="mt-1 text-sm font-medium text-stone-900 dark:text-stone-100">&ldquo;{q.question}&rdquo;</p>
              </div>
            }
          >
            <div className="measure mt-4 space-y-4 border-l border-stone-200 pl-4 dark:border-stone-800">
              <div>
                <Eyebrow>Why they ask it</Eyebrow>
                <p className="mt-1 text-sm leading-relaxed text-stone-600 dark:text-stone-300">{q.why}</p>
              </div>
              <div>
                <Eyebrow>A strong answer</Eyebrow>
                <p className="mt-1 text-sm leading-relaxed text-stone-600 dark:text-stone-300">{q.goodAnswer}</p>
              </div>
            </div>
          </Disclose>
        </div>
      ))}
    </div>
  );
}

/* ---------- roadmap ---------- */
export function Roadmap({ items }: { items: RoadmapItem[] }) {
  return (
    <ol className="divide-y divide-stone-200 dark:divide-stone-800">
      {items.map((m) => (
        <li key={m.id} className="grid gap-2 py-5 first:pt-0 sm:grid-cols-[110px_1fr] sm:gap-6">
          <div>
            <p className="text-sm font-medium text-stone-900 dark:text-stone-100">{m.week}</p>
            <span className={cn("mt-1.5 inline-block rounded-full px-2 py-0.5 text-xs font-medium", SEVERITY[m.priority].soft)}>
              {SEVERITY[m.priority].label}
            </span>
          </div>
          <div className="measure">
            <p className="text-sm font-medium text-stone-900 dark:text-stone-100">{m.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-stone-600 dark:text-stone-400">{m.body}</p>
            <p className="mt-2 text-xs text-stone-400">
              Impact {m.impact} · Difficulty {m.difficulty} · {m.owner}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ---------- checklist ---------- */
export function Checklist({ items }: { items: ChecklistItem[] }) {
  const [done, setDone] = useState<Record<string, boolean>>({});
  const count = useMemo(() => items.filter((i) => done[i.id]).length, [done, items]);
  const groups = useMemo(() => {
    const m = new Map<string, ChecklistItem[]>();
    items.forEach((i) => m.set(i.group, [...(m.get(i.group) ?? []), i]));
    return [...m.entries()];
  }, [items]);

  return (
    <div>
      <div className="flex items-center justify-between">
        <Eyebrow>Progress</Eyebrow>
        <span className="num text-sm text-stone-500">{count} of {items.length}</span>
      </div>
      <Progress value={(count / items.length) * 100} className="mt-2" />

      <div className="mt-7 space-y-7">
        {groups.map(([group, listItems]) => (
          <div key={group}>
            <Eyebrow>{group}</Eyebrow>
            <ul className="mt-2">
              {listItems.map((it) => {
                const on = !!done[it.id];
                return (
                  <li key={it.id}>
                    <button
                      onClick={() => setDone((d) => ({ ...d, [it.id]: !d[it.id] }))}
                      aria-pressed={on}
                      className="flex w-full items-start gap-3 rounded px-1 py-2 text-left transition-colors hover:bg-stone-100 dark:hover:bg-stone-900"
                    >
                      <span className={cn(
                        "mt-px grid h-4 w-4 shrink-0 place-items-center rounded border transition-colors",
                        on ? "border-stone-900 bg-stone-900 dark:border-stone-100 dark:bg-stone-100" : "border-stone-300 dark:border-stone-700"
                      )}>
                        {on && <Check size={10} strokeWidth={3} className="text-white dark:text-stone-900" />}
                      </span>
                      <span className={cn("text-sm leading-relaxed",
                        on ? "text-stone-400 line-through dark:text-stone-600" : "text-stone-700 dark:text-stone-300")}>
                        {it.label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- export ---------- */
export function ExportBar({ onPdf, summary }: { onPdf: () => void; summary: string }) {
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);
  const flash = (fn: (v: boolean) => void) => { fn(true); setTimeout(() => fn(false), 1800); };

  return (
    <div className="no-print flex flex-wrap gap-2">
      <Button onClick={onPdf} icon={<Download size={14} />}>Download PDF</Button>
      <Button variant="secondary"
        onClick={async () => { try { await navigator.clipboard.writeText(window.location.href); flash(setShared); } catch {} }}
        icon={shared ? <CheckCircle2 size={14} className="text-emerald-600" /> : <Share2 size={14} />}>
        {shared ? "Link copied" : "Share"}
      </Button>
      <Button variant="secondary"
        onClick={async () => { try { await navigator.clipboard.writeText(summary); flash(setCopied); } catch {} }}
        icon={copied ? <CheckCircle2 size={14} className="text-emerald-600" /> : <Copy size={14} />}>
        {copied ? "Copied" : "Copy summary"}
      </Button>
    </div>
  );
}
