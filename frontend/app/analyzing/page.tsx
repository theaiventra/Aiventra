"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, ErrorState, Label, Logo, ProcessingState } from "@/components/ui";
import { ApiError, api, loadSession, memoryApi, recordHistory, saveSession } from "@/lib/api";
import { authEnabled, currentSession } from "@/lib/supabase";
import type { Depth } from "@/lib/report-types";
import { workspaceScope, workspaceStorage } from "@/lib/workspace-storage";

const FULL_STAGES = [
  { key: "summary", label: "Summarising the interview", ms: 900 },
  { key: "problem", label: "Validating the problem", ms: 1100 },
  { key: "market", label: "Sizing the market", ms: 1000 },
  { key: "competition", label: "Mapping competition", ms: 1200 },
  { key: "model", label: "Testing the business model", ms: 900 },
  { key: "risk", label: "Identifying critical risks", ms: 1100 },
  { key: "screening", label: "Checking the screening checklist", ms: 900 },
  { key: "score", label: "Scoring investment readiness", ms: 800 },
];

const QUICK_STAGES = [
  { key: "summary", label: "Reading back what you said", ms: 800 },
  { key: "judge", label: "Weighing the business", ms: 1000 },
  { key: "score", label: "Scoring the overview", ms: 800 },
];

export default function Analyzing() {
  const router = useRouter();
  const [depth, setDepth] = useState<Depth>("full");
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const stages = depth === "quick" ? QUICK_STAGES : FULL_STAGES;

  useEffect(() => {
    if (step >= stages.length - 1) return;
    const t = setTimeout(() => setStep((s) => s + 1), stages[step].ms);
    return () => clearTimeout(t);
  }, [step, stages]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const scope = workspaceScope();
    const s = loadSession();
    if (!s.profile || !s.transcript?.length) {
      setError("No interview found. Start from the beginning.");
      return;
    }
    const d: Depth = s.depth ?? "full";
    setDepth(d);

    const done = (id: string, path: string) => {
      setStep(99);
      setTimeout(() => router.push(`${path}/${id}`), 400);
    };

    /* Save to the account if there is one. Wrapped and awaited-but-ignored on
       purpose: a founder who has just answered thirty questions must never lose
       their report because a database call failed. Local storage still holds it. */
    const remember = async (report: Parameters<typeof recordHistory>[0], kind: Depth) => {
      if (!authEnabled) return;
      try {
        if (!(await currentSession()) || workspaceScope() !== scope) return;
        // Keep the id this run was saved under. Without it nothing can ever
        // BECOME a returning founder — the next interview would create a second
        // startup instead of adding a session to this one.
        const saved = await memoryApi.saveRun({
          profile: s.profile!,
          checklist: s.checklist ?? [],
          depth: kind,
          ...(kind === "quick" ? { quick: report as never } : { report: report as never }),
          startupId: s.startupId,
          questionsAsked: (s.transcript ?? []).length,
          finishedEarly: Boolean(s.finishedEarly),
        });
        if (saved?.startupId && workspaceScope() === scope && (loadSession().report?.id === report.id || loadSession().quick?.id === report.id)) {
          saveSession({
            startupId: saved.startupId,
            ...(kind === "full" ? { savedReportId: (report as { id?: string }).id } : {}),
          });
        }
      } catch (e) {
        console.warn("could not save this run to your account", e);
      }
    };

    if (d === "quick") {
      api.buildQuickReport(s.profile, s.transcript)
        .then((quick) => {
          if (workspaceScope() !== scope) throw new Error("Your account changed. Return to the interview in the original workspace.");
          saveSession({ quick });
          recordHistory(quick, "quick");
          void remember(quick, "quick");
          try { workspaceStorage.setItem(`aiventra:quick:${quick.id}`, JSON.stringify(quick)); } catch {}
          done(quick.id, "/overview");
        })
        .catch((e) => setError(e instanceof ApiError ? e.message : String(e)));
    } else {
      api.buildReport(s.profile, s.transcript, s.checklist ?? [])
        .then((report) => {
          if (workspaceScope() !== scope) throw new Error("Your account changed. Return to the interview in the original workspace.");
          saveSession({ report });
          recordHistory(report, "full");
          void remember(report, "full");
          done(report.id, "/report");
        })
        .catch((e) => setError(e instanceof ApiError ? e.message : String(e)));
    }
  }, [router]);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="px-6 py-6">
        <Link href="/" aria-label="Aiventra home"><Logo size={24} /></Link>
      </header>
      <div className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center px-6 pb-32">
        {error ? (
          <>
            <ErrorState title="Could not generate the report" body={error} onRetry={() => window.location.reload()} />
            <div className="mt-4">
              <Button variant="secondary" onClick={() => router.push("/onboarding")}>Start over</Button>
            </div>
          </>
        ) : (
          <>
            <Label>{depth === "quick" ? "Quick overview" : "Full analysis"}</Label>
            <h1 className="mt-4 text-h1 font-medium text-ink-900 dark:text-ink-50">
              Analysing your startup
            </h1>
            <p className="mt-3 text-base text-ink-600 dark:text-ink-400">
              {depth === "quick"
                ? "A short read, checked against what you actually said."
                : "Each section is generated separately, then checked against what you actually said."}
            </p>
            <div className="mt-9">
              <ProcessingState stages={stages} current={step} />
            </div>
            <p className="mt-9 text-sm text-ink-500 dark:text-ink-400">
              {depth === "quick" ? "Usually about 10 seconds." : "This usually takes 20 to 40 seconds."}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
