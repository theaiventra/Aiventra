"use client";
import { ArrowUpRight, BookOpen, FileText, Plus, Settings, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useAccount } from "@/components/AccountButton";
import { AppShell } from "@/components/AppShell";
import { CountUp, Reveal, Stagger, StaggerItem } from "@/components/motion";
import { Button, Divider, Index, Label, Skeleton, TONE, cn, toneForScore } from "@/components/ui";
import {
  api, deleteAnalysis, loadReport, memoryApi, saveSession, unfinished,
} from "@/lib/api";
import { authEnabled } from "@/lib/supabase";
import type { HistoryEntry } from "@/lib/types";
import type { Depth } from "@/lib/report-types";
import { hasLegacyWorkspace, importLegacyWorkspace } from "@/lib/workspace-storage";

const STAGE = { idea: "Idea", mvp: "Built", revenue: "Earning" } as const;

const QUICK = [
  { href: "/onboarding", label: "Start an analysis", icon: Plus },
  { href: "/founder", label: "Your investor profile", icon: Users },
  { href: "/report/aiventra", label: "See a sample report", icon: FileText },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function Dashboard() {
  const router = useRouter();
  const account = useAccount();
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);
  const [draft, setDraft] = useState<{ name: string; answered: number; depth: Depth } | null>(null);
  const [legacy, setLegacy] = useState(false);
  const [savedIds, setSavedIds] = useState<Record<string, string>>({});

  const refresh = useCallback(() => {
    setLegacy(hasLegacyWorkspace());
    api.getHistory().then(setHistory);
    setDraft(unfinished());
    // Map saved startup names to their ids, so a re-run continues the same
    // startup instead of creating a new one.
    if (authEnabled) {
      memoryApi.startups()
        .then(({ startups }) => setSavedIds(Object.fromEntries(
          startups.map((s) => [s.name.toLowerCase(), s.id]))))
        .catch(() => setSavedIds({}));
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh, account.ready, account.email]);

  /** Re-run an existing analysis. Carrying the startup id is what turns the
      next interview into session two rather than a second startup. */
  function rerun(e: React.MouseEvent, h: HistoryEntry) {
    e.preventDefault();
    e.stopPropagation();
    const report = loadReport(h.id);
    if (unfinished() && !window.confirm("You have an unfinished interview. Starting this analysis will replace that draft. Continue?")) return;
    saveSession({
      startupId: savedIds[h.name.toLowerCase()],
      profile: report?.profile,
      transcript: [], checklist: [], report: undefined, quick: undefined,
      depth: h.kind ?? "full", savedReportId: undefined, interviewState: undefined, finishedEarly: false,
    });
    router.push("/onboarding?rerun=1");
  }

  function remove(e: React.MouseEvent, h: HistoryEntry) {
    // Keep the action independent of report navigation.
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm(`Remove the local copy of the analysis for ${h.name}? Saved account reports are not deleted.`)) return;
    deleteAnalysis(h.id);
    refresh();
  }

  const latest = history?.[0];
  const previous = latest && history?.slice(1).find(h =>
    h.name.trim().toLowerCase() === latest.name.trim().toLowerCase() &&
    (h.kind ?? "full") === (latest.kind ?? "full"));
  const delta = latest && previous ? latest.overall - previous.overall : null;

  return (
    <AppShell>
      <Reveal>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <Label>Your workspace</Label>
            <h1 className="mt-4 text-display font-medium text-ink-950 dark:text-ink-50">
              Your analyses
            </h1>
            <p className="measure mt-3 text-base text-ink-600 dark:text-ink-400">
              Every idea you have put through an interview lives here, with its report and
              its score. Open one to read it again, or start a new one.
            </p>
          </div>
          <Link href="/onboarding"><Button icon={<Plus size={14} />}>New analysis</Button></Link>
        </div>
      </Reveal>

      {legacy && (
        <div className="mt-6 rounded-lg border border-ink-200 px-5 py-4 dark:border-ink-800">
          <p className="text-sm text-ink-700 dark:text-ink-300">Previous browser data is kept separately to protect account privacy. Import it only if the analyses belong to you.</p>
          <Button className="mt-3" variant="secondary" onClick={() => {
            if (!window.confirm("Import previous browser analyses into this workspace? Only continue if they belong to you.")) return;
            if (importLegacyWorkspace()) refresh();
            else window.alert("The old data has been retained. This workspace already contains data or storage is unavailable.");
          }}>Import previous browser analyses</Button>
        </div>
      )}
      {/* Signed out: say what an account adds, once, without blocking anything. */}
      {account.enabled && account.ready && !account.signedIn && (
        <Reveal>
          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-ink-200 px-5 py-4 dark:border-ink-800">
            <div>
              <p className="text-sm font-medium text-ink-900 dark:text-ink-100">
                Sign in so Aiventra remembers your startup
              </p>
              <p className="mt-0.5 text-sm text-ink-600 dark:text-ink-400">
                Your next interview picks up from what you told it last time, and your scores are tracked over time.
              </p>
            </div>
            <div className="flex gap-2">
              <Link href="/login"><Button size="sm">Sign in</Button></Link>
              <Link href="/signup"><Button size="sm" variant="secondary">Create account</Button></Link>
            </div>
          </div>
        </Reveal>
      )}

      {/* Picking up an interview you walked away from. */}
      {draft && (
        <Reveal>
          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-amber-600/30 bg-amber-600/[0.05] px-5 py-4">
            <div>
              <p className="text-sm font-medium text-ink-900 dark:text-ink-100">
                You have an unfinished interview for {draft.name}
              </p>
              <p className="mt-0.5 text-sm text-ink-600 dark:text-ink-400">
                {draft.answered} {draft.answered === 1 ? "question" : "questions"} answered so far.
              </p>
            </div>
            <Link href="/interview"><Button size="sm" variant="secondary">Continue</Button></Link>
          </div>
        </Reveal>
      )}

      {history === null ? (
        <div className="mt-16 space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : history.length === 0 ? (
        /* A first-time user used to be shown demo rows here. An honest empty
           screen that tells them what to do is more useful than fake data. */
        <>
          <Divider className="mt-12" />
          <div className="py-16">
            <h2 className="text-h1 font-medium text-ink-950 dark:text-ink-50">
              You have not created an analysis yet
            </h2>
            <p className="measure mt-3 text-base leading-relaxed text-ink-600 dark:text-ink-400">
              Start your first analysis to have your idea examined properly: whether the problem
              is real, who else is solving it, how you could stand out, and what to work on
              first. It takes about fifteen minutes, or five for the short version, and you do
              not need an account.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/onboarding">
                <Button size="lg" icon={<Plus size={15} />}>Start your first analysis</Button>
              </Link>
              <Link href="/report/aiventra">
                <Button size="lg" variant="secondary" icon={<FileText size={15} />}>
                  See a sample report first
                </Button>
              </Link>
            </div>
          </div>
        </>
      ) : (
        <>
          <Stagger className="mt-16 grid grid-cols-12 gap-y-10" gap={0.07}>
            <StaggerItem className="col-span-6 lg:col-span-3">
              <Label>Latest score</Label>
              <p className={cn("num mt-3 text-numeral font-medium", TONE[toneForScore(latest!.overall)].text)}>
                <CountUp to={latest!.overall} />
              </p>
            </StaggerItem>
            {delta !== null && (
              <StaggerItem className="col-span-6 lg:col-span-3">
                <Label>Change for this startup</Label>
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
                <div className="group grid grid-cols-1 items-center gap-3 py-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-5">
                  <Link
                    href={`${h.kind === "quick" ? "/overview" : "/report"}/${h.id}`}
                    className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 lg:grid-cols-[2rem_minmax(0,1fr)_auto]"
                  >
                  <div className="hidden lg:block">
                    <Index n={i + 1} className="transition-colors group-hover:text-ink-950 dark:group-hover:text-ink-100" />
                  </div>
                  <div className="min-w-0">
                    <p className="break-words text-h2 text-ink-950 dark:text-ink-50">
                      {h.name}
                    </p>
                    <p className="label mt-2">
                      {h.date} · {STAGE[h.stage]} · {h.kind === "quick" ? "Quick overview" : "Full analysis"} · Complete
                    </p>
                  </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className={cn("num text-h1 font-medium", TONE[toneForScore(h.overall)].text)}>{h.overall.toFixed(1)}</span>
                      <ArrowUpRight size={16} className="text-ink-500 dark:text-ink-400" aria-hidden="true" />
                    </div>
                  </Link>
                  <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
                    <button
                      onClick={(e) => rerun(e, h)}
                      title="Run this again and see what has changed"
                      aria-label={`Run the analysis for ${h.name} again`}
                      className="min-h-10 rounded-full border border-ink-300 px-3 py-2 text-xs text-ink-600 transition-colors hover:border-ink-900 hover:text-ink-950 dark:border-ink-700 dark:text-ink-400 dark:hover:border-ink-100 dark:hover:text-ink-100"
                    >
                      Run again
                    </button>
                    <button
                      onClick={(e) => remove(e, h)}
                      aria-label={`Delete the analysis for ${h.name}`}
                      className="grid h-10 w-10 place-items-center rounded text-ink-500 transition-colors hover:bg-rose-600/10 hover:text-rose-700 dark:text-ink-400 dark:hover:text-rose-400"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </StaggerItem>
            ))}
          </Stagger>
        </>
      )}

      <Divider className="mt-16" />
      <div className="py-10">
        <Label>Quick access</Label>
        <div className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
          {QUICK.map((q) => (
            <Link key={q.href} href={q.href}
              className="inline-flex items-center gap-2 text-sm text-ink-600 transition-colors hover:text-ink-950 dark:text-ink-400 dark:hover:text-ink-100">
              <q.icon size={14} /> {q.label}
            </Link>
          ))}
          <span className="inline-flex items-center gap-2 text-sm text-ink-400 dark:text-ink-400">
            <BookOpen size={14} /> Help is in the top bar
          </span>
        </div>
        <p className="mt-6 text-xs leading-relaxed text-ink-400 dark:text-ink-400">
          {account.signedIn
            ? `Signed in as ${account.email}. Your interview memory and scores are saved to your account; this list itself is kept in this browser.`
            : "Your analyses are saved in this browser only. Clearing your browser data removes them, and they will not appear on another device."}
        </p>
      </div>
    </AppShell>
  );
}
