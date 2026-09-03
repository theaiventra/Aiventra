"use client";
import { ArrowUpRight, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { CountUp, Reveal, Stagger, StaggerItem } from "@/components/motion";
import { Button, Divider, EmptyState, Index, Label, Skeleton, TONE, cn, toneForScore } from "@/components/ui";
import { api } from "@/lib/api";
import type { HistoryEntry } from "@/lib/types";

const STAGE = { idea: "Idea", mvp: "Built", revenue: "Earning" } as const;

export default function Dashboard() {
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);
  useEffect(() => { api.getHistory().then(setHistory); }, []);

  const latest = history?.[0];
  const previous = history?.[1];
  const delta = latest && previous ? latest.overall - previous.overall : null;

  return (
    <AppShell>
      <Reveal>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <Label>Workspace</Label>
            <h1 className="mt-4 text-display font-medium text-ink-950 dark:text-ink-50">Analyses</h1>
          </div>
          <Link href="/onboarding"><Button icon={<Plus size={14} />}>New analysis</Button></Link>
        </div>
      </Reveal>

      {history === null ? (
        <div className="mt-16 space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : history.length === 0 ? (
        <>
          <Divider className="mt-12" />
          <EmptyState
            title="Nothing here yet"
            body="Run your first interview and you'll get a scored readiness report, with your own words as the evidence behind every claim."
            action={<Link href="/onboarding"><Button>Start an analysis</Button></Link>}
          />
        </>
      ) : (
        <>
          {/* metrics as typography, not tiles */}
          <Stagger className="mt-16 grid grid-cols-12 gap-y-10" gap={0.07}>
            <StaggerItem className="col-span-6 lg:col-span-3">
              <Label>Current readiness</Label>
              <p className={cn("num mt-3 text-numeral font-medium", TONE[toneForScore(latest!.overall)].text)}>
                <CountUp to={latest!.overall} />
              </p>
            </StaggerItem>
            {delta !== null && (
              <StaggerItem className="col-span-6 lg:col-span-3">
                <Label>Change</Label>
                <p className={cn("num mt-3 text-numeral font-medium",
                  delta >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400")}>
                  {delta >= 0 ? "+" : "−"}<CountUp to={Math.abs(delta)} />
                </p>
              </StaggerItem>
            )}
            <StaggerItem className="col-span-6 lg:col-span-3">
              <Label>Analyses</Label>
              <p className="num mt-3 text-numeral font-medium text-ink-950 dark:text-ink-50">
                <CountUp to={history.length} decimals={0} />
              </p>
            </StaggerItem>
          </Stagger>

          <Divider className="mt-16" />

          <Stagger className="divide-y divide-ink-200 dark:divide-ink-800" gap={0.05}>
            {history.map((h, i) => (
              <StaggerItem key={h.id}>
                <Link
                  href={`${h.kind === "quick" ? "/overview" : "/report"}/${h.id}`}
                  className="group grid grid-cols-12 items-center gap-4 py-7 transition-colors"
                >
                  <div className="col-span-1 hidden lg:block">
                    <Index n={i + 1} className="transition-colors group-hover:text-ink-950 dark:group-hover:text-ink-100" />
                  </div>
                  <div className="col-span-8 min-w-0 lg:col-span-7">
                    <p className="text-h2 text-ink-950 transition-transform duration-300 group-hover:translate-x-1 dark:text-ink-50">
                      {h.name}
                    </p>
                    <p className="label mt-2">
                      {h.date} · {STAGE[h.stage]} · {h.kind === "quick" ? "Quick overview" : "Full analysis"}
                    </p>
                  </div>
                  <div className="col-span-4 flex items-center justify-end gap-6 lg:col-span-4">
                    <span className={cn("num text-h1 font-medium", TONE[toneForScore(h.overall)].text)}>
                      {h.overall.toFixed(1)}
                    </span>
                    <ArrowUpRight size={16}
                      className="text-ink-300 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink-950 dark:text-ink-700 dark:group-hover:text-ink-100" />
                  </div>
                </Link>
              </StaggerItem>
            ))}
          </Stagger>
        </>
      )}
    </AppShell>
  );
}
