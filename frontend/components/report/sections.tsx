"use client";
import { Check, CheckCircle2, Copy, Download, Globe, Info, Link as LinkIcon, Share2 } from "lucide-react";
import { useMemo, useState } from "react";
import type {
  BusinessModel, CategoryScore, ChecklistItem, Competitor, CompetitiveIntelligence,
  CompetitivePosition, DecisionPlan,
  FullReport, GoToMarket,
  InvestorPerspective, InvestorQuestion, LiveIntelligence, MarketCard,
  MarketIntelligence,
  ProblemValidation, Risk,
  RejectionRisk, RoadmapItem, Source, Swot,
} from "@/lib/report-types";
import { Button, ConfidenceMeter, Index, Label, Progress, TONE, cn, toneForScore } from "@/components/ui";
import { CountUp, Stagger, StaggerItem } from "@/components/motion";
import { Disclose, SEVERITY } from "./primitives";
import { ScoreBar } from "./charts";

const list = "space-y-2.5";
const bullet = "flex gap-2.5 text-sm leading-relaxed text-ink-600 dark:text-ink-300";

function Dot({ className }: { className: string }) {
  return <span className={cn("mt-[7px] h-1 w-1 shrink-0 rounded-full", className)} />;
}

/* ---------- executive ---------- */
export function Executive({ data }: { data: FullReport["executive"] }) {
  // Weaknesses are missing from reports saved before the summary carried them,
  // so an empty column is dropped rather than shown as a bare heading.
  const cols = [
    { t: "Top strengths", items: data.strengths, dot: TONE.good.dot },
    { t: "Top weaknesses", items: data.weaknesses ?? [], dot: TONE.caution.dot },
    { t: "Critical risks", items: data.risks, dot: TONE.risk.dot },
  ].filter((c) => c.items.length);
  return (
    <div className="space-y-12">
      <Stagger
        className={cn("grid gap-x-8 gap-y-12", cols.length > 2 ? "md:grid-cols-3" : "md:grid-cols-2")}
        gap={0.08}
      >
        {cols.map((c, ci) => (
          <StaggerItem key={c.t}>
            <div className="flex items-baseline gap-3">
              <Index n={ci + 1} />
              <Label>{c.t}</Label>
            </div>
            <ul className={cn(list, "mt-4")}>
              {c.items.map((t, i) => <li key={i} className={bullet}><Dot className={c.dot} />{t}</li>)}
            </ul>
          </StaggerItem>
        ))}
      </Stagger>

      {!!data.nextSteps.length && (
        <div>
          <Label>Recommended actions, in priority order</Label>
          <ol className="mt-4 divide-y divide-ink-200 dark:divide-ink-800">
            {data.nextSteps.map((t, i) => (
              <li key={i} className="grid gap-1 py-4 first:pt-0 last:pb-0 sm:grid-cols-[110px_1fr] sm:gap-6">
                <span className="label pt-0.5">Priority {i + 1}</span>
                <span className="measure text-sm leading-relaxed text-ink-800 dark:text-ink-200">{t}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/* ---------- scores ---------- */
export function Scores({ scores }: { scores: CategoryScore[] }) {
  return (
    <div className="divide-y divide-ink-200 dark:divide-ink-800">
      {scores.map((s) => (
        <div key={s.key} className="py-4 first:pt-0">
          <Disclose
            summary={
              <div>
                <div className="flex items-baseline gap-5">
                  <span className={cn("num w-12 text-h1 font-medium tabular-nums", TONE[toneForScore(s.score)].text)}>
                    <CountUp to={s.score} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="text-sm font-medium text-ink-900 dark:text-ink-100">{s.label}</span>
                      <ConfidenceMeter level={s.confidence} />
                    </div>
                    <p className="mt-0.5 text-sm text-ink-500 dark:text-ink-400">{s.reason}</p>
                  </div>
                </div>
                <div className="mt-4 pl-[68px]"><ScoreBar score={s.score} /></div>
              </div>
            }
          >
            <div className="measure mt-4 pl-[68px]">
              <p className="text-sm leading-relaxed text-ink-600 dark:text-ink-300">{s.detail}</p>
              {s.evidence && <p className="mt-2 text-xs text-ink-400">Evidence: {s.evidence}</p>}

              {/* The score as a ladder rather than a verdict: every number comes
                  with the specific thing that would raise it. */}
              {s.toNextLevel && (
                <div className="mt-4 border-l-2 border-ink-900 pl-3.5 dark:border-ink-100">
                  <span className="text-micro font-semibold uppercase text-ink-400">
                    To reach the next level{s.band ? ` (you are at ${s.band})` : ""}
                  </span>
                  <p className="mt-1 text-sm leading-relaxed text-ink-800 dark:text-ink-200">
                    {s.toNextLevel}
                  </p>
                </div>
              )}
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
    { label: "Pain level", v: data.urgency }, { label: "Frequency", v: data.frequency },
    { label: "Evidence strength", v: data.evidenceStrength },
  ];
  return (
    <div className="space-y-9">
      <blockquote className="measure border-l-2 border-ink-300 pl-4 text-base italic text-ink-700 dark:border-ink-700 dark:text-ink-300">
        &ldquo;{data.statement}&rdquo;
      </blockquote>

      <div className="grid gap-8 sm:grid-cols-3">
        {blocks.map(({ label, v }) => (
          <div key={label}>
            <Label>{label}</Label>
            <p className={cn("mt-1.5 text-sm font-medium", TONE[v.tone].text)}>{v.level}</p>
            <p className="mt-2 text-sm leading-relaxed text-ink-600 dark:text-ink-400">{v.body}</p>
          </div>
        ))}
      </div>

      <div>
        <Label>Existing alternatives</Label>
        <div className="mt-3 divide-y divide-ink-200 dark:divide-ink-800">
          {data.alternatives.map((a) => (
            <div key={a.name} className="flex gap-3 py-3 first:pt-0">
              <Dot className={TONE[a.tone].dot} />
              <div className="measure">
                <p className="text-sm font-medium text-ink-800 dark:text-ink-200">{a.name}</p>
                <p className="mt-0.5 text-sm text-ink-600 dark:text-ink-400">{a.body}</p>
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
      <Label>{title}</Label>
      <ol className="mt-3 space-y-3">
        {items.map((r, i) => (
          <li key={i} className="flex gap-3 text-sm leading-relaxed text-ink-600 dark:text-ink-300">
            <span className="num shrink-0 text-ink-300 dark:text-ink-700">{String(i + 1).padStart(2, "0")}</span>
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
            <Label>{c.label}</Label>
          </div>
          {c.metric && <p className={cn("mt-1.5 text-sm font-medium", TONE[c.tone].text)}>{c.metric}</p>}
          <p className="mt-1 text-sm font-medium text-ink-800 dark:text-ink-200">{c.headline}</p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-600 dark:text-ink-400">{c.body}</p>
        </div>
      ))}
    </div>
  );
}

/* ---------- decisions ---------- */
const RAISE = {
  not_yet: { label: "Not yet", cls: "text-rose-700 dark:text-rose-400" },
  nearly: { label: "Nearly", cls: "text-amber-700 dark:text-amber-400" },
  yes: { label: "Yes", cls: "text-emerald-700 dark:text-emerald-400" },
} as const;

const APPLY_KIND = {
  incubator: "Incubator", accelerator: "Accelerator", competition: "Competition",
  grant: "Grant", programme: "Programme",
} as const;

export function Decisions({ data }: { data: DecisionPlan }) {
  if (!data.thisWeek.length && !data.oneThing && !data.biggestRisk.risk &&
      !data.customerQuestions.length && !data.pivots.length && !data.pivotNote &&
      !data.milestones.length && !data.raiseNote && !data.applyTo.length &&
      data.readinessAssessed !== true) {
    return (
      <p className="measure text-sm leading-relaxed text-ink-600 dark:text-ink-300">
        The decision plan is unavailable for this report. Review any recommendations and
        next steps in the other sections.
      </p>
    );
  }
  return (
    <div className="space-y-12">
      {data.oneThing && (
        <div className="rounded-lg border border-ink-900 bg-white p-6 dark:border-ink-100 dark:bg-ink-950">
          <Label>If you do one thing</Label>
          <p className="measure mt-3 text-h2 leading-snug text-ink-950 dark:text-ink-50">
            {data.oneThing}
          </p>
        </div>
      )}

      {!!data.thisWeek.length && (
        <div>
          <Label>This week</Label>
          <div className="mt-4 divide-y divide-ink-200 dark:divide-ink-800">
            {data.thisWeek.map((p) => (
              <div key={p.rank} className="py-5 first:pt-0 last:pb-0">
                <div className="flex items-baseline gap-3">
                  <Index n={p.rank} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink-900 dark:text-ink-100">{p.action}</p>
                    <p className="mt-1 text-sm text-ink-600 dark:text-ink-400">{p.why}</p>
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-400">
                      {p.timeEstimate && <span>Takes about {p.timeEstimate}</span>}
                      {p.doneWhen && <span>Done when: {p.doneWhen}</span>}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {data.biggestRisk.risk && (
        <div className="border-l-2 border-rose-600 pl-4">
          <Label>The one thing most likely to kill this</Label>
          <p className="mt-2 text-h3 font-medium text-ink-950 dark:text-ink-50">{data.biggestRisk.risk}</p>
          <p className="measure mt-2 text-sm leading-relaxed text-ink-600 dark:text-ink-300">
            {data.biggestRisk.whyFatal}
          </p>
          {data.biggestRisk.killCondition && (
            <p className="mt-3 text-sm text-ink-800 dark:text-ink-200">
              <span className="text-ink-400">You will know it is fatal if: </span>
              {data.biggestRisk.killCondition}
            </p>
          )}
          {data.biggestRisk.cheapestTest && (
            <p className="mt-1.5 text-sm text-ink-800 dark:text-ink-200">
              <span className="text-ink-400">Cheapest way to find out: </span>
              {data.biggestRisk.cheapestTest}
            </p>
          )}
        </div>
      )}

      {/* The script, not advice about asking. This is the part a chatbot does not
          hand you: words you can paste into a message today. */}
      {!!data.customerQuestions.length && (
        <div>
          <Label>Ask customers these, word for word</Label>
          <p className="mt-2 text-xs text-ink-400">
            Each asks what someone already does. None asks whether they would use it &mdash;
            that question gets a yes from everyone and teaches you nothing.
          </p>
          <ol className="mt-4 space-y-5">
            {data.customerQuestions.map((q, i) => (
              <li key={q.question + i}>
                <p className="text-sm font-medium text-ink-900 dark:text-ink-100">
                  &ldquo;{q.question}&rdquo;
                </p>
                {q.whyAsk && <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">Tests: {q.whyAsk}</p>}
                {q.whatWouldChangeYourMind && (
                  <p className="mt-0.5 text-xs text-ink-500 dark:text-ink-400">
                    You are wrong if they say: {q.whatWouldChangeYourMind}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}

      {(data.pivots.length > 0 || data.pivotNote) && (
        <div>
          <Label>If it does not work, the next versions</Label>
          {data.pivotNote && (
            <p className="measure mt-2 text-sm leading-relaxed text-ink-600 dark:text-ink-300">
              {data.pivotNote}
            </p>
          )}
          <div className="mt-4 divide-y divide-ink-200 dark:divide-ink-800">
            {data.pivots.map((p) => (
              <div key={p.rank} className="py-5 first:pt-0 last:pb-0">
                <p className="text-sm font-medium text-ink-900 dark:text-ink-100">{p.pivot}</p>
                <p className="mt-1.5 text-sm text-ink-800 dark:text-ink-200">
                  <span className="text-ink-400">Only if: </span>{p.trigger}
                </p>
                <div className="mt-2 grid gap-x-8 gap-y-1 text-xs text-ink-500 dark:text-ink-400 sm:grid-cols-2">
                  {p.keeps && <span>Keeps: {p.keeps}</span>}
                  {p.changes && <span>Changes: {p.changes}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <Label>Ready to raise?</Label>
          {data.readinessAssessed === false ? (
            <p className="text-h2 font-medium text-ink-500 dark:text-ink-400">Not assessed</p>
          ) : (
            <p className={cn("text-h2 font-medium", RAISE[data.readyToRaise].cls)}>
              {RAISE[data.readyToRaise].label}
            </p>
          )}
        </div>
        {data.raiseNote && (
          <p className="measure mt-2 text-sm leading-relaxed text-ink-600 dark:text-ink-300">
            {data.raiseNote}
          </p>
        )}
        {!!data.milestones.length && (
          <div className="mt-5 divide-y divide-ink-200 dark:divide-ink-800">
            {data.milestones.map((m) => (
              <div key={m.order} className="flex items-baseline gap-3 py-4 first:pt-0 last:pb-0">
                <Index n={m.order} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink-900 dark:text-ink-100">{m.milestone}</p>
                  <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">{m.whyInvestorsCare}</p>
                  {m.doneWhen && (
                    <p className="mt-0.5 text-xs text-ink-400">Done when: {m.doneWhen}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {!!data.applyTo.length && (
        <div>
          <Label>Where to apply</Label>
          <p className="mt-2 text-xs text-ink-400">
            Types of place and what they publish about their own criteria. We do not name
            individual investors or characterise anyone.
          </p>
          <div className="mt-4 divide-y divide-ink-200 dark:divide-ink-800">
            {data.applyTo.map((a, i) => (
              <div key={a.whatKind + i} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <span className="rounded-full bg-ink-100 px-2 py-0.5 text-xs font-medium text-ink-600 dark:bg-ink-900 dark:text-ink-400">
                    {APPLY_KIND[a.kind]}
                  </span>
                  <p className="text-sm font-medium text-ink-900 dark:text-ink-100">{a.whatKind}</p>
                </div>
                <p className="mt-1.5 text-sm text-ink-600 dark:text-ink-400">{a.whatTheyLookFor}</p>
                {a.whenReady && (
                  <p className="mt-1 text-xs text-ink-400">Apply once: {a.whenReady}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- live sector intelligence ---------- */
const HEAT = {
  quiet: { label: "Quiet", body: "Little has happened here recently." },
  active: { label: "Active", body: "There is steady movement in this space." },
  crowded: { label: "Crowded", body: "Several funded players are already here." },
  consolidating: { label: "Consolidating", body: "Acquisitions are concentrating this space." },
  unknown: { label: "Unclear", body: "Not enough was found to judge." },
} as const;

const KIND = {
  funding: "Raised", acquisition: "Acquired", launch: "Launched",
  shutdown: "Shut down", regulation: "Rule change", other: "News",
} as const;

export function Live({ data }: { data: LiveIntelligence }) {
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <div>
          <Label>This space right now</Label>
          <p className="mt-2 text-h1 font-medium text-ink-950 dark:text-ink-50">
            {HEAT[data.heat].label}
          </p>
          <p className="mt-1 text-sm text-ink-600 dark:text-ink-400">{HEAT[data.heat].body}</p>
        </div>
        {data.searchedAt && (
          <p className="text-xs text-ink-400">Searched {data.searchedAt}</p>
        )}
      </div>

      <p className="measure text-sm leading-relaxed text-ink-600 dark:text-ink-300">{data.summary}</p>

      {!data.researched && (
        <div className="flex items-start gap-2.5 rounded-md border border-amber-600/30 bg-amber-600/[0.05] px-3.5 py-2.5 text-xs leading-relaxed text-ink-600 dark:text-ink-300">
          <Info size={13} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            Nothing here was looked up. What a model remembers about a sector goes out of
            date quietly, so we would rather report nothing than something stale.
          </span>
        </div>
      )}

      {!!data.signals.length && (
        <div className="divide-y divide-ink-200 dark:divide-ink-800">
          {data.signals.map((sg, i) => (
            <div key={sg.headline + i} className="py-5 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-medium",
                  sg.kind === "shutdown"
                    ? "bg-rose-600/10 text-rose-700 dark:text-rose-400"
                    : sg.kind === "funding"
                      ? "bg-emerald-600/10 text-emerald-700 dark:text-emerald-400"
                      : "bg-ink-100 text-ink-600 dark:bg-ink-900 dark:text-ink-400"
                )}>
                  {KIND[sg.kind]}
                </span>
                {sg.who && <span className="text-sm font-medium text-ink-900 dark:text-ink-100">{sg.who}</span>}
                {sg.amount && <span className="num text-sm tabular-nums text-ink-800 dark:text-ink-200">{sg.amount}</span>}
                <span className="text-xs text-ink-400">{sg.date || "date not given"}</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-700 dark:text-ink-300">{sg.headline}</p>
              {sg.soWhat && (
                <p className="mt-1.5 text-sm leading-relaxed text-ink-600 dark:text-ink-400">
                  <span className="text-ink-400">What it means for you: </span>{sg.soWhat}
                </p>
              )}
              <Sources items={sg.sources} />
            </div>
          ))}
        </div>
      )}

      {data.whatThisMeans && (
        <div className="border-l-2 border-ink-900 pl-4 dark:border-ink-100">
          <Label>Reading the pattern</Label>
          <p className="measure mt-2 text-sm leading-relaxed text-ink-800 dark:text-ink-200">
            {data.whatThisMeans}
          </p>
        </div>
      )}

      {!!data.nothingFoundOn.length && (
        <p className="text-xs leading-relaxed text-ink-400 dark:text-ink-400">
          Nothing recent was found on: {data.nothingFoundOn.join(", ")}.
        </p>
      )}
    </div>
  );
}

/* ---------- market research ---------- */
const VERDICT_LABEL = {
  aligned: "Your estimate matches what is published",
  founder_too_small: "Your estimate is narrower than the published figures",
  founder_too_large: "Your estimate is larger than the published figures",
  not_comparable: "Your estimate and the published figures measure different things",
  no_estimate: "You have not estimated this yet",
} as const;

export function MarketResearch({ data }: { data: MarketIntelligence }) {
  if (!data.findings.length && !data.founderEstimate) {
    return (
      <p className="measure text-sm leading-relaxed text-ink-600 dark:text-ink-300">
        {data.summary}
      </p>
    );
  }
  return (
    <div className="space-y-9">
      <p className="measure text-sm leading-relaxed text-ink-600 dark:text-ink-300">{data.summary}</p>

      {/* Being honest about where the numbers came from matters most here: a
          market size is the first figure a selection panel attacks. */}
      <div className={cn(
        "flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 text-xs leading-relaxed",
        data.researched
          ? "border-emerald-600/25 bg-emerald-600/[0.04] text-ink-600 dark:text-ink-300"
          : "border-amber-600/30 bg-amber-600/[0.05] text-ink-600 dark:text-ink-300"
      )}>
        {data.researched ? <Globe size={13} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                         : <Info size={13} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />}
        <span>
          {data.researched
            ? <>Every figure below links to the page it came from. Anything we could not source
               is shown without a number rather than estimated.</>
            : <>Web research is off, so no published figures were looked up. Your own count is
               the only number here, which is not a weakness &mdash; it is just worth saying out loud.</>}
        </span>
      </div>

      {/* The two numbers, side by side. This is the part a chatbot cannot do. */}
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="rounded-lg border border-ink-300 p-5 dark:border-ink-700">
          <Label>What you told us</Label>
          <p className="mt-3 text-sm leading-relaxed text-ink-800 dark:text-ink-200">
            {data.founderEstimate || "You had not worked this out yet."}
          </p>
        </div>
        <div className="rounded-lg border border-ink-300 p-5 dark:border-ink-700">
          <Label>How that compares</Label>
          <p className="mt-3 text-sm font-medium text-ink-900 dark:text-ink-100">
            {VERDICT_LABEL[data.verdict]}
          </p>
          {data.gap && (
            <p className="mt-2 text-sm leading-relaxed text-ink-600 dark:text-ink-400">{data.gap}</p>
          )}
        </div>
      </div>

      {!!data.findings.length && (
        <div>
          <Label>What the research found</Label>
          <div className="mt-4 divide-y divide-ink-200 dark:divide-ink-800">
            {data.findings.map((f, i) => (
              <div key={f.label + i} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <p className="text-sm font-medium text-ink-900 dark:text-ink-100">{f.label}</p>
                  {f.figure ? (
                    <p className="num text-h2 font-medium tabular-nums text-ink-950 dark:text-ink-50">
                      {f.figure}
                      {f.period && <span className="ml-2 text-xs font-normal text-ink-400">{f.period}</span>}
                    </p>
                  ) : (
                    <p className="text-xs text-ink-400">No figure we could source</p>
                  )}
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-600 dark:text-ink-400">{f.claim}</p>
                <Sources items={f.sources} />
              </div>
            ))}
          </div>
        </div>
      )}

      {data.whatToCount && (
        <div className="border-l-2 border-ink-900 pl-4 dark:border-ink-100">
          <Label>The cheapest way to firm this up</Label>
          <p className="mt-2 text-sm leading-relaxed text-ink-800 dark:text-ink-200">
            {data.whatToCount}
          </p>
        </div>
      )}

      {!!data.notFound.length && (
        <p className="text-xs leading-relaxed text-ink-400 dark:text-ink-400">
          Nothing published was found on: {data.notFound.join(", ")}.
        </p>
      )}
    </div>
  );
}

/* ---------- competition ---------- */
const TYPE_LABEL = {
  direct: "Does the same thing",
  indirect: "Solves it differently",
  substitute: "What they use instead",
} as const;

function Sources({ items }: { items?: Source[] }) {
  if (!items?.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {items.map((s, i) => (
        <a key={s.url + i} href={s.url} target="_blank" rel="noopener noreferrer"
          title={s.title || s.url}
          className="inline-flex items-center gap-1 rounded border border-ink-200 px-1.5 py-0.5 text-xs
                     text-ink-500 dark:text-ink-400 transition hover:border-ink-400 hover:text-ink-800
                     dark:border-ink-800 dark:text-ink-400 dark:hover:text-ink-200">
          <LinkIcon size={10} />
          {(() => { try { return new URL(s.url).hostname.replace(/^www\./, ""); } catch { return "source"; } })()}
        </a>
      ))}
    </div>
  );
}

const COMPETITOR_GROUPS: { type: Competitor["type"]; title: string }[] = [
  { type: "direct", title: "Direct competitors" },
  { type: "indirect", title: "Indirect competitors" },
  { type: "substitute", title: "What customers use instead" },
];

export function Competition({
  rows, intel, position,
}: { rows: Competitor[]; intel?: CompetitiveIntelligence; position?: CompetitivePosition }) {
  const researched = intel?.researched ?? false;
  const advantages = position?.advantages ?? [];
  const weaknesses = position?.weaknesses ?? [];
  return (
    <div className="space-y-7">
      {intel?.summary && (
        <p className="measure text-sm leading-relaxed text-ink-600 dark:text-ink-300">{intel.summary}</p>
      )}

      {/* Being honest about where this came from is the whole point. */}
      <div className={cn(
        "flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 text-xs leading-relaxed",
        researched
          ? "border-emerald-600/25 bg-emerald-600/[0.04] text-ink-600 dark:text-ink-300"
          : "border-amber-600/30 bg-amber-600/[0.05] text-ink-600 dark:text-ink-300"
      )}>
        {researched ? <Globe size={13} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    : <Info size={13} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />}
        <span>
          {researched
            ? <>Names marked <strong className="font-medium">Sources linked</strong> were found on the web and link to
               the page they came from. Names without it come from the model&apos;s general knowledge, so verify
               those yourself before quoting them.</>
            : <>Web research is off, so this list comes from the model&apos;s general knowledge rather than pages
               we looked up. Treat it as a starting point: search each name and check its pricing yourself.</>}
        </span>
      </div>

      <div className="-mx-6 overflow-x-auto px-6">
        <table className="w-full min-w-[900px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-ink-300 dark:border-ink-700">
              {["Who", "What they do", "Price", "Where they are weak", "Your edge"].map((h) => (
                <th key={h} className="pb-2.5 pr-6 text-micro font-semibold uppercase text-ink-400">{h}</th>
              ))}
            </tr>
          </thead>
          {COMPETITOR_GROUPS.map((g) => {
            const items = rows.filter((c) => c.type === g.type);
            if (!items.length) return null;
            return (
          <tbody key={g.type} className="divide-y divide-ink-200 dark:divide-ink-800">
            <tr>
              <td colSpan={5} className="label pb-2 pt-7">{g.title} · {items.length}</td>
            </tr>
            {items.map((c) => (
              <tr key={c.name} className="align-top">
                <td className="py-4 pr-6">
                  <p className="font-medium text-ink-900 dark:text-ink-100">{c.name}</p>
                  <p className="mt-1 text-xs text-ink-400">{TYPE_LABEL[c.type]}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className={cn("inline-block rounded-full px-2 py-0.5 text-xs font-medium", SEVERITY[c.threat].soft)}>
                      {SEVERITY[c.threat].label}
                    </span>
                    {c.verified && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/10 px-2 py-0.5
                                       text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 size={10} /> Sources linked
                      </span>
                    )}
                  </div>
                  <Sources items={c.sources} />
                </td>
                <td className="py-4 pr-6 text-ink-600 dark:text-ink-400">
                  {c.whatItDoes || c.position}
                  {c.targetCustomer && (
                    <p className="mt-1 text-xs text-ink-400">For: {c.targetCustomer}</p>
                  )}
                </td>
                <td className="py-4 pr-6 tabular-nums text-ink-600 dark:text-ink-400">
                  {c.pricing || <span className="text-ink-400">Not found</span>}
                </td>
                <td className="py-4 pr-6 text-ink-600 dark:text-ink-400">
                  {c.weaknesses || <span className="text-ink-400">Nothing found</span>}
                </td>
                <td className="py-4 font-medium text-ink-800 dark:text-ink-200">
                  {c.differentiation || c.opportunity}
                </td>
              </tr>
            ))}
          </tbody>
            );
          })}
        </table>
      </div>

      {(advantages.length > 0 || weaknesses.length > 0) && (
        <div className="grid gap-9 pt-2 lg:grid-cols-2">
          {advantages.length > 0 && (
            <div>
              <Label>Your competitive advantages</Label>
              <ul className={cn(list, "mt-3")}>
                {advantages.map((t, i) => <li key={i} className={bullet}><Dot className={TONE.good.dot} />{t}</li>)}
              </ul>
            </div>
          )}
          {weaknesses.length > 0 && (
            <div>
              <Label>Where the competition is stronger</Label>
              <ul className={cn(list, "mt-3")}>
                {weaknesses.map((t, i) => <li key={i} className={bullet}><Dot className={TONE.risk.dot} />{t}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- where you can win ---------- */
const DIFFICULTY = {
  low: { label: "Easy to do", cls: "text-emerald-700 dark:text-emerald-400" },
  medium: { label: "Some work", cls: "text-amber-700 dark:text-amber-400" },
  high: { label: "Hard", cls: "text-rose-700 dark:text-rose-400" },
} as const;
const IMPACT = { high: "Big difference", medium: "Some difference", low: "Small difference" } as const;

export function Edge({ data }: { data: CompetitiveIntelligence }) {
  const empty = !data.gaps.length && !data.differentiation.length && !data.positioning;
  if (empty) {
    return (
      <p className="measure text-sm leading-relaxed text-ink-600 dark:text-ink-300">
        Not enough was said about the competition to work this out. Name two or three products a
        customer could use instead of yours, and run the interview again.
      </p>
    );
  }
  return (
    <div className="space-y-12">
      {data.positioning && (
        <div className="rounded-lg border border-ink-300 bg-white p-6 dark:border-ink-700 dark:bg-ink-950">
          <Label>The line to use</Label>
          <p className="measure mt-3 text-h2 leading-snug text-ink-900 dark:text-ink-50">
            &ldquo;{data.positioning}&rdquo;
          </p>
          <p className="mt-2 text-xs text-ink-400">
            Say this when someone asks why you and not the obvious alternative.
          </p>
        </div>
      )}

      {!!data.gaps.length && (
        <div>
          <Label>What the market is not doing</Label>
          <Stagger className="mt-4 grid gap-x-8 gap-y-7 md:grid-cols-2" gap={0.06}>
            {data.gaps.map((g) => (
              <StaggerItem key={g.gap}>
                <div className="flex items-baseline gap-2">
                  <p className="font-medium text-ink-900 dark:text-ink-100">{g.gap}</p>
                  <span className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
                    g.confidence === "observed"
                      ? "bg-emerald-600/10 text-emerald-700 dark:text-emerald-400"
                      : "bg-ink-100 text-ink-500 dark:bg-ink-900 dark:text-ink-400"
                  )}>
                    {g.confidence === "observed" ? "Seen in the research" : "Our reading"}
                  </span>
                </div>
                {g.evidence && (
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-600 dark:text-ink-400">{g.evidence}</p>
                )}
                {g.opportunity && (
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-800 dark:text-ink-200">{g.opportunity}</p>
                )}
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      )}

      {!!data.differentiation.length && (
        <div>
          <Label>Ways you could stand out</Label>
          <div className="mt-4 divide-y divide-ink-200 dark:divide-ink-800">
            {data.differentiation.map((d, i) => (
              <div key={d.area + i} className="py-6 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <div className="flex items-baseline gap-3">
                    <Index n={i + 1} />
                    <p className="font-medium text-ink-900 dark:text-ink-100">{d.area}</p>
                  </div>
                  <p className="text-xs text-ink-400">
                    <span className={DIFFICULTY[d.difficulty].cls}>{DIFFICULTY[d.difficulty].label}</span>
                    {" · "}{IMPACT[d.impact]}
                  </p>
                </div>
                <dl className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                  {d.marketDoesToday && (
                    <div>
                      <dt className="text-micro font-semibold uppercase text-ink-400">Everyone else</dt>
                      <dd className="mt-1 text-sm leading-relaxed text-ink-600 dark:text-ink-400">{d.marketDoesToday}</dd>
                    </div>
                  )}
                  {d.yourOpportunity && (
                    <div>
                      <dt className="text-micro font-semibold uppercase text-ink-400">You could</dt>
                      <dd className="mt-1 text-sm leading-relaxed text-ink-800 dark:text-ink-200">{d.yourOpportunity}</dd>
                    </div>
                  )}
                </dl>
                {d.howToDoIt && (
                  <p className="measure mt-3 text-sm leading-relaxed text-ink-600 dark:text-ink-300">
                    <span className="text-ink-400">How: </span>{d.howToDoIt}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {!!data.doNotCopy.length && (
        <div>
          <Label>Do not copy these</Label>
          <ul className={cn(list, "mt-4")}>
            {data.doNotCopy.map((x) => (
              <li key={x} className={bullet}><Dot className="bg-rose-600" />{x}</li>
            ))}
          </ul>
        </div>
      )}

      {!!data.sources.length && (
        <div>
          <Label>Pages this came from</Label>
          <Sources items={data.sources} />
        </div>
      )}
    </div>
  );
}

/* ---------- model + gtm ---------- */
function DefList({ rows }: { rows: { label: string; body?: string }[] }) {
  return (
    <dl className="divide-y divide-ink-200 dark:divide-ink-800">
      {rows.filter((r) => r.body).map((r) => (
        <div key={r.label} className="grid gap-1 py-4 first:pt-0 sm:grid-cols-[180px_1fr] sm:gap-6">
          <dt className="label pt-0.5">{r.label}</dt>
          <dd className="measure text-sm leading-relaxed text-ink-600 dark:text-ink-300">{r.body}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Model({ data }: { data: BusinessModel }) {
  return (
    <div className="space-y-9">
      <DefList rows={[
        { label: "Revenue model", body: data.revenue }, { label: "Pricing", body: data.pricing },
        { label: "Margins", body: data.margins }, { label: "Scalability", body: data.scalability },
        { label: "Recurring revenue", body: data.recurring },
      ]} />
      <div className="grid gap-9 lg:grid-cols-2">
        <div>
          <Label>Risks</Label>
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
              <p className="text-sm font-medium text-ink-900 dark:text-ink-100">{c.name}</p>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-600 dark:text-ink-400">{c.body}</p>
          </div>
        ))}
      </div>
      <DefList rows={[
        { label: "Customer acquisition", body: data.acquisition },
        { label: "Distribution", body: data.distribution },
        { label: "Sales", body: data.sales },
        { label: "Marketing", body: data.marketing }, { label: "Early adopters", body: data.earlyAdopters },
      ]} />
      {data.marketingRisks?.length ? (
        <div className="grid gap-9 lg:grid-cols-2">
          <div>
            <Label>Marketing risks</Label>
            <ul className={cn(list, "mt-3")}>
              {data.marketingRisks.map((r, i) => <li key={i} className={bullet}><Dot className={TONE.risk.dot} />{r}</li>)}
            </ul>
          </div>
          <Recommendations items={data.recommendations} />
        </div>
      ) : (
        // Reports saved before marketing risks existed keep the full-width list.
        <Recommendations items={data.recommendations} />
      )}
    </div>
  );
}

/* ---------- risks ---------- */
const RISK_GROUPS: { key: NonNullable<Risk["category"]>; title: string }[] = [
  { key: "business", title: "Business risks" },
  { key: "technical", title: "Technical risks" },
  { key: "market", title: "Market risks" },
  { key: "execution", title: "Execution risks" },
];
const SEVERITY_ORDER: Risk["severity"][] = ["critical", "high", "medium", "low"];

function RiskRow({ r, showSeverity }: { r: Risk; showSeverity: boolean }) {
  return (
    <div className="py-4 first:pt-0">
      <Disclose
        summary={
          <div className="measure">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <p className="text-sm font-medium text-ink-900 dark:text-ink-100">{r.title}</p>
              {showSeverity && (
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", SEVERITY[r.severity].soft)}>
                  {SEVERITY[r.severity].label}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm leading-relaxed text-ink-600 dark:text-ink-400">{r.description}</p>
          </div>
        }
      >
        <div className="measure mt-4 space-y-4 border-l border-ink-200 pl-4 dark:border-ink-800">
          <div>
            <Label>Why it matters</Label>
            <p className="mt-1 text-sm leading-relaxed text-ink-600 dark:text-ink-300">{r.whyItMatters}</p>
          </div>
          <div>
            <Label>Mitigation</Label>
            <p className="mt-1 text-sm leading-relaxed text-ink-600 dark:text-ink-300">{r.mitigation}</p>
          </div>
        </div>
      </Disclose>
    </div>
  );
}

export function Risks({ risks }: { risks: Risk[] }) {
  // Reports saved before risks carried a kind have none to group by, so those
  // keep the older layout: grouped by how severe they are.
  const byKind = risks.some((r) => r.category);

  if (!byKind) {
    return (
      <div className="space-y-8">
        {SEVERITY_ORDER.map((sev) => {
          const items = risks.filter((r) => r.severity === sev);
          if (!items.length) return null;
          return (
            <div key={sev}>
              <div className="flex items-center gap-2">
                <span className={cn("h-1.5 w-1.5 rounded-full", SEVERITY[sev].dot)} />
                <Label>{SEVERITY[sev].label} · {items.length}</Label>
              </div>
              <div className="mt-3 divide-y divide-ink-200 dark:divide-ink-800">
                {items.map((r) => <RiskRow key={r.id} r={r} showSeverity={false} />)}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-10">
      {RISK_GROUPS.map((g) => {
        const items = risks
          .filter((r) => (r.category ?? "business") === g.key)
          .sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
        if (!items.length) return null;
        return (
          <div key={g.key}>
            <Label>{g.title} · {items.length}</Label>
            <div className="mt-3 divide-y divide-ink-200 dark:divide-ink-800">
              {items.map((r) => <RiskRow key={r.id} r={r} showSeverity />)}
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
    <div className="grid gap-x-10 gap-y-10 sm:grid-cols-2">
      {q.map((s) => (
        <div key={s.t} className="border-t border-ink-200 pt-5 dark:border-ink-800">
          <div className="flex items-baseline justify-between gap-2">
            <Label>{s.t}</Label>
            <span className="text-micro uppercase text-ink-300 dark:text-ink-700">{s.hint}</span>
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
          <span className="text-sm text-ink-500 dark:text-ink-400">on the evidence available today</span>
        </div>
        <p className="measure mt-4 text-base leading-relaxed text-ink-700 dark:text-ink-300">{data.verdict}</p>
      </div>

      <div className="grid gap-9 lg:grid-cols-2">
        <div>
          <Label>What concerns me</Label>
          <ul className={cn(list, "mt-3")}>
            {data.concerns.map((c, i) => <li key={i} className={bullet}><Dot className="bg-rose-600" />{c}</li>)}
          </ul>
        </div>
        <div>
          <Label>Evidence that is missing</Label>
          <ul className={cn(list, "mt-3")}>
            {data.missingEvidence.map((c, i) => <li key={i} className={bullet}><Dot className="bg-ink-300 dark:bg-ink-700" />{c}</li>)}
          </ul>
        </div>
      </div>

      <div>
        <Label>Milestones before fundraising</Label>
        <ol className="mt-3 divide-y divide-ink-200 dark:divide-ink-800">
          {data.milestones.map((m, i) => (
            <li key={m.title} className="flex gap-4 py-4 first:pt-0">
              <span className="num shrink-0 text-ink-300 dark:text-ink-700">{String(i + 1).padStart(2, "0")}</span>
              <div className="measure">
                <p className="text-sm font-medium text-ink-900 dark:text-ink-100">
                  {m.title} <span className="font-normal text-ink-400">· {m.timeframe}</span>
                </p>
                <p className="mt-1 text-sm leading-relaxed text-ink-600 dark:text-ink-400">{m.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="border-l-2 border-ink-900 pl-4 dark:border-ink-100">
        <Label>Recommendation</Label>
        <p className="measure mt-2 text-sm leading-relaxed text-ink-700 dark:text-ink-300">{data.recommendation}</p>
      </div>
    </div>
  );
}

/* ---------- questions ---------- */
export function Questions({ items }: { items: InvestorQuestion[] }) {
  return (
    <div className="divide-y divide-ink-200 dark:divide-ink-800">
      {items.map((q, i) => (
        <div key={i} className="py-4 first:pt-0">
          <Disclose
            summary={
              <div className="flex items-baseline gap-4">
                <Index n={i + 1} className="w-5 shrink-0" />
                <div className="measure">
                  <span className="label">{q.category}</span>
                  <p className="mt-1 text-sm font-medium text-ink-900 dark:text-ink-100">&ldquo;{q.question}&rdquo;</p>
                </div>
              </div>
            }
          >
            <div className="measure ml-9 mt-4 space-y-4 border-l border-ink-200 pl-4 dark:border-ink-800">
              <div>
                <Label>Why they ask it</Label>
                <p className="mt-1 text-sm leading-relaxed text-ink-600 dark:text-ink-300">{q.why}</p>
              </div>
              <div>
                <Label>A strong answer</Label>
                <p className="mt-1 text-sm leading-relaxed text-ink-600 dark:text-ink-300">{q.goodAnswer}</p>
              </div>
            </div>
          </Disclose>
        </div>
      ))}
    </div>
  );
}

/* ---------- rejection risks ---------- */
/** Founder only. The wording comes from the backend's risk table, unchanged. */
export function RejectionRisks({ items }: { items: RejectionRisk[] }) {
  return (
    <ol className="divide-y divide-ink-200 dark:divide-ink-800">
      {items.map((r) => (
        <li key={r.rank} className="flex items-baseline gap-4 py-5 first:pt-0">
          <Index n={r.rank} className="w-5 shrink-0" />
          <div className="measure space-y-4">
            <p className="text-sm font-medium text-ink-900 dark:text-ink-100">{r.risk}</p>
            {r.founder_quote && (
              <blockquote className="text-sm italic text-ink-600 dark:text-ink-400">
                &ldquo;{r.founder_quote}&rdquo;
                <cite className="mt-1.5 block not-italic label">your words, verbatim</cite>
              </blockquote>
            )}
            <div>
              <Label>What the panel may ask</Label>
              <p className="mt-1 text-sm leading-relaxed text-ink-600 dark:text-ink-300">&ldquo;{r.panel_question}&rdquo;</p>
            </div>
            <div>
              <Label>Fix this first</Label>
              <p className="mt-1 text-sm leading-relaxed text-ink-600 dark:text-ink-300">{r.first_fix}</p>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ---------- roadmap ---------- */
export function Roadmap({ items }: { items: RoadmapItem[] }) {
  return (
    <ol className="divide-y divide-ink-200 dark:divide-ink-800">
      {items.map((m) => (
        <li key={m.id} className="grid gap-2 py-5 first:pt-0 sm:grid-cols-[110px_1fr] sm:gap-6">
          <div>
            <p className="text-sm font-medium text-ink-900 dark:text-ink-100">{m.week}</p>
            <span className={cn("mt-1.5 inline-block rounded-full px-2 py-0.5 text-xs font-medium", SEVERITY[m.priority].soft)}>
              {SEVERITY[m.priority].label}
            </span>
          </div>
          <div className="measure">
            <p className="text-sm font-medium text-ink-900 dark:text-ink-100">{m.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-ink-600 dark:text-ink-400">{m.body}</p>
            <p className="mt-2 text-xs text-ink-400">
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
        <Label>Progress</Label>
        <span className="num text-sm text-ink-500 dark:text-ink-400">{count} of {items.length}</span>
      </div>
      <Progress value={(count / items.length) * 100} className="mt-2" />

      <div className="mt-7 space-y-7">
        {groups.map(([group, listItems]) => (
          <div key={group}>
            <Label>{group}</Label>
            <ul className="mt-2">
              {listItems.map((it) => {
                const on = !!done[it.id];
                return (
                  <li key={it.id}>
                    <button
                      onClick={() => setDone((d) => ({ ...d, [it.id]: !d[it.id] }))}
                      aria-pressed={on}
                      className="flex w-full items-start gap-3 rounded px-1 py-2 text-left transition-colors hover:bg-ink-100 dark:hover:bg-ink-900"
                    >
                      <span className={cn(
                        "mt-px grid h-4 w-4 shrink-0 place-items-center rounded border transition-colors",
                        on ? "border-ink-900 bg-ink-900 dark:border-ink-100 dark:bg-ink-100" : "border-ink-300 dark:border-ink-700"
                      )}>
                        {on && <Check size={10} strokeWidth={3} className="text-white dark:text-ink-900" />}
                      </span>
                      <span className={cn("text-sm leading-relaxed",
                        on ? "text-ink-400 line-through dark:text-ink-400" : "text-ink-700 dark:text-ink-300")}>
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
        icon={shared ? <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" /> : <Share2 size={14} />}>
        {shared ? "Link copied" : "Share"}
      </Button>
      <Button variant="secondary"
        onClick={async () => { try { await navigator.clipboard.writeText(summary); flash(setCopied); } catch {} }}
        icon={copied ? <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" /> : <Copy size={14} />}>
        {copied ? "Copied" : "Copy summary"}
      </Button>
    </div>
  );
}
