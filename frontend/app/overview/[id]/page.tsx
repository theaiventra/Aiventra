"use client";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { HelpPanel } from "@/components/Term";
import { AccountSaveStatus } from "@/components/report/AccountSaveStatus";
import { Dial } from "@/components/report/charts";
import {
  AiLabel, Button, Chip, Divider, Label, Logo, Skeleton, TONE, cn, toneForScore,
} from "@/components/ui";
import { ApiError, loadSession, memoryApi } from "@/lib/api";
import { authEnabled, currentSession, rememberNext } from "@/lib/supabase";
import { useAccount } from "@/components/AccountButton";
import type { QuickReport } from "@/lib/report-types";
import { hasLegacyWorkspace, workspaceStorage } from "@/lib/workspace-storage";

const STAGE = { idea: "Just an idea", mvp: "Something built", revenue: "People paying" } as const;

export default function Overview({ params }: { params: { id: string } }) {
  const account = useAccount();
  const [resolved, setResolved] = useState<{ id: string; report: QuickReport | null; error?: string } | null>(null);
  const report = resolved?.id === params.id ? resolved.report : null;
  const missing = resolved?.id === params.id && !report;

  useEffect(() => {
    let cancelled = false;
    const id = params.id;
    const valid = (value: unknown): value is QuickReport => {
      if (!value || typeof value !== "object") return false;
      const r = value as QuickReport;
      return r.id === id && r.kind === "quick" && !!r.profile && Array.isArray(r.scores);
    };
    const s = loadSession().quick;
    if (valid(s)) { setResolved({ id, report: s }); return; }
    try {
      const raw = workspaceStorage.getItem(`aiventra:quick:${id}`);
      const saved = raw ? JSON.parse(raw) : null;
      if (valid(saved)) { setResolved({ id, report: saved }); return; }
    } catch { /* storage unavailable */ }
    void (async () => {
      try {
        const remote = authEnabled && await currentSession() ? await memoryApi.report(id) : null;
        if (!cancelled) setResolved({ id, report: valid(remote) ? remote : null });
      } catch (error) {
        if (!cancelled) setResolved({ id, report: null,
          error: error instanceof ApiError && error.status === 404 ? undefined : "The saved overview could not be retrieved. Please retry." });
      }
    })();
    return () => { cancelled = true; };
  }, [params.id]);

  if (missing) {
    return (
      <div className="mx-auto max-w-[560px] px-6 py-24 text-center">
        <h1 className="text-h3 text-ink-900 dark:text-ink-100">{resolved?.error ? "Overview unavailable" : "Overview not found"}</h1>
        <p className="mt-2 text-sm text-ink-600 dark:text-ink-400">
          {resolved?.error ?? "This overview was not found in this browser or account. Sign in to recover saved reports."}
          {hasLegacyWorkspace() && "Analyses made before the latest update are still in this browser: open My analyses and choose Import previous browser analyses."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/dashboard"><Button>My analyses</Button></Link>
          {account.enabled && account.ready && !account.signedIn && <Link href="/login" onClick={() => rememberNext(`/overview/${encodeURIComponent(params.id)}`)}><Button variant="secondary">Sign in</Button></Link>}
          {resolved?.error && <Button variant="secondary" onClick={() => window.location.reload()}>Retry</Button>}
          <Link href="/onboarding"><Button variant="ghost">Start an analysis</Button></Link>
        </div>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="mx-auto max-w-[680px] space-y-4 px-6 py-24">
        <Skeleton className="h-10 w-1/2" /><Skeleton className="h-32 w-full" />
      </div>
    );
  }

  const tone = toneForScore(report.overall);

  return (
    <div className="min-h-screen">
      <header className="no-print sticky top-0 z-40 border-b border-ink-200 bg-ink-50/85 backdrop-blur-md dark:border-ink-800 dark:bg-ink-950/85">
        <div className="mx-auto flex h-14 max-w-[720px] items-center justify-between px-6">
          <Link href="/" aria-label="Aiventra home"><Logo size={22} /></Link>
          <div className="flex items-center gap-2"><HelpPanel /><ThemeToggle /></div>
        </div>
      </header>

      <div className="mx-auto max-w-[720px] px-6 py-12">
        <Link href="/dashboard" className="no-print mb-6 inline-block text-sm text-ink-600 underline underline-offset-4 dark:text-ink-400">My analyses</Link>
        <AccountSaveStatus reportId={report.id} />
        <div className="flex flex-wrap items-center gap-2">
          <Label>Quick overview</Label>
          <Chip>{STAGE[report.profile.stage]}</Chip>
          <AiLabel className="ml-auto" />
        </div>

        <h1 className="mt-5 text-display font-medium text-ink-900 dark:text-ink-50">
          {report.profile.name}
        </h1>
        <p className="measure mt-3 text-base text-ink-600 dark:text-ink-400">
          {report.profile.oneLiner}
        </p>

        {/* verdict */}
        <div className="mt-10 flex flex-col gap-7 sm:flex-row sm:items-center">
          <Dial value={report.overall} />
          <div className="min-w-0 flex-1">
            <p className={cn("text-h2 font-medium", TONE[tone].text)}>{report.verdict}</p>
            <p className="measure mt-2 text-base leading-relaxed text-ink-700 dark:text-ink-300">
              {report.summary}
            </p>
          </div>
        </div>

        <Divider className="my-10" />

        {/* scores */}
        <Label>Scores</Label>
        <div className="mt-4 divide-y divide-ink-200 dark:divide-ink-800">
          {report.scores.map((s) => (
            <div key={s.key} className="grid grid-cols-[2.25rem_minmax(0,1fr)] items-baseline gap-x-4 gap-y-1 py-3 first:pt-0 sm:grid-cols-[2.25rem_9rem_minmax(0,1fr)]">
              <span className={cn("num w-9 text-lg font-medium", TONE[toneForScore(s.score)].text)}>
                {s.score.toFixed(1)}
              </span>
              <span className="min-w-0 break-words text-sm font-medium text-ink-900 dark:text-ink-100">
                {s.label}
              </span>
              <span className="col-start-2 min-w-0 break-words text-sm text-ink-500 dark:text-ink-400 sm:col-start-3">{s.note}</span>
            </div>
          ))}
        </div>

        <Divider className="my-10" />

        <div className="grid gap-9 sm:grid-cols-2">
          <div>
            <Label>Working</Label>
            <ul className="mt-3 space-y-2.5">
              {report.strengths.map((t, i) => (
                <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-ink-600 dark:text-ink-300">
                  <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-emerald-600" />{t}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <Label>Not working</Label>
            <ul className="mt-3 space-y-2.5">
              {report.weaknesses.map((t, i) => (
                <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-ink-600 dark:text-ink-300">
                  <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-rose-600" />{t}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {report.biggestRisk && (
          <>
            <Divider className="my-10" />
            <Label>Biggest risk</Label>
            <p className="mt-3 text-h3 text-ink-900 dark:text-ink-100">{report.biggestRisk}</p>
            <p className="measure mt-2 text-sm leading-relaxed text-ink-600 dark:text-ink-400">
              {report.riskWhy}
            </p>
          </>
        )}

        {report.nextStep && (
          <div className="mt-10 border-l-2 border-ink-900 pl-4 dark:border-ink-100">
            <Label>Do this next</Label>
            <p className="measure mt-2 text-base leading-relaxed text-ink-800 dark:text-ink-200">
              {report.nextStep}
            </p>
          </div>
        )}

        {/* upsell to the full thing */}
        <div className="no-print mt-12 rounded-lg border border-ink-300 bg-white p-6 dark:border-ink-700 dark:bg-ink-950">
          <p className="text-h3 text-ink-900 dark:text-ink-100">Want the full picture?</p>
          <p className="measure mt-1.5 text-sm leading-relaxed text-ink-600 dark:text-ink-400">
            The full analysis covers additional assessment areas with a competitor table, risk register, an
            investor&rsquo;s verdict, the questions you&rsquo;ll be asked and a 90-day plan.
            About fifteen minutes.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href={`/onboarding?upgrade=${encodeURIComponent(report.id)}`}><Button icon={<ArrowRight size={14} />}>Run the full analysis</Button></Link>
            <Link href="/dashboard"><Button variant="secondary">Back to analyses</Button></Link>
          </div>
        </div>

        <p className="mt-8 text-xs text-ink-400 dark:text-ink-400">
          Generated {report.createdAt} from your quick interview. AI-generated analysis based on founder-reported information; verify important claims before relying on it.
        </p>
      </div>
    </div>
  );
}
