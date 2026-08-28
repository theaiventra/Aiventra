"use client";
import { ArrowUpRight, FileText, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Button, Card, Divider, EmptyState, Eyebrow, Skeleton, TONE, cn, toneForScore } from "@/components/ui";
import { api } from "@/lib/api";
import type { HistoryEntry } from "@/lib/types";

const STAGE = { idea: "Idea", mvp: "MVP", revenue: "Revenue" } as const;

export default function Dashboard() {
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);
  useEffect(() => { api.getHistory().then(setHistory); }, []);

  const latest = history?.[0];
  const previous = history?.[1];
  const delta = latest && previous ? latest.overall - previous.overall : null;

  return (
    <AppShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-h1 font-medium text-stone-900 dark:text-stone-50">Analyses</h1>
          <p className="mt-1.5 text-sm text-stone-600 dark:text-stone-400">
            Every interview you have run, and how your readiness is moving.
          </p>
        </div>
        <Link href="/onboarding"><Button icon={<Plus size={15} />}>New analysis</Button></Link>
      </div>

      {history === null ? (
        <div className="mt-10 space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : history.length === 0 ? (
        <Card className="mt-10">
          <EmptyState
            icon={<FileText size={18} />}
            title="No analyses yet"
            body="Run your first interview and you'll get a scored readiness report, with your own words as the evidence behind every claim."
            action={<Link href="/onboarding"><Button>Start an analysis</Button></Link>}
          />
        </Card>
      ) : (
        <>
          <div className="mt-10 flex flex-wrap items-baseline gap-x-10 gap-y-4">
            <div>
              <Eyebrow>Current readiness</Eyebrow>
              <p className={cn("num mt-1.5 text-display font-medium", TONE[toneForScore(latest!.overall)].text)}>
                {latest!.overall.toFixed(1)}
              </p>
            </div>
            {delta !== null && (
              <div>
                <Eyebrow>Change</Eyebrow>
                <p className={cn("num mt-1.5 text-h1 font-medium", delta >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400")}>
                  {delta >= 0 ? "+" : ""}{delta.toFixed(1)}
                </p>
                <p className="mt-0.5 text-xs text-stone-500">since {previous!.date}</p>
              </div>
            )}
            <div>
              <Eyebrow>Analyses</Eyebrow>
              <p className="num mt-1.5 text-h1 font-medium text-stone-900 dark:text-stone-100">{history.length}</p>
            </div>
          </div>

          <Divider className="mt-10" />

          <ul className="divide-y divide-stone-200 dark:divide-stone-800">
            {history.map((h) => (
              <li key={h.id}>
                <Link href={`${h.kind === "quick" ? "/overview" : "/report"}/${h.id}`} className="group flex items-center justify-between gap-4 py-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-stone-900 dark:text-stone-100">{h.name}</p>
                    <p className="mt-0.5 text-xs text-stone-500">
                      {h.date} · {STAGE[h.stage]} · {h.kind === "quick" ? "Quick overview" : "Full analysis"}
                    </p>
                  </div>
                  <div className="flex items-center gap-5">
                    <span className={cn("num text-lg font-medium", TONE[toneForScore(h.overall)].text)}>
                      {h.overall.toFixed(1)}
                    </span>
                    <ArrowUpRight size={15} className="text-stone-300 transition-colors group-hover:text-stone-900 dark:text-stone-700 dark:group-hover:text-stone-100" />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </AppShell>
  );
}
