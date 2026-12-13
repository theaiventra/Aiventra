"use client";
import { Mic } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { HelpPanel } from "@/components/Term";
import { ReportBody } from "@/components/report/ReportBody";
import { Button, Logo } from "@/components/ui";
import { ApiError, loadReport, loadSession, memoryApi } from "@/lib/api";
import { authEnabled, currentSession, rememberNext } from "@/lib/supabase";
import { useAccount } from "@/components/AccountButton";
import { FULL_REPORT } from "@/lib/report-mock";
import type { FullReport } from "@/lib/report-types";
import { hasLegacyWorkspace } from "@/lib/workspace-storage";

export default function Report({ params }: { params: { id: string } }) {
  const account = useAccount();
  const isSample = params.id === FULL_REPORT.id;
  const [resolved, setResolved] = useState<{ id: string; report: FullReport | null; error?: string } | null>(null);
  const report = isSample ? FULL_REPORT : resolved?.id === params.id ? resolved.report : null;
  const loading = !isSample && resolved?.id !== params.id;

  useEffect(() => {
    if (isSample) return;
    let cancelled = false;
    const id = params.id;
    const valid = (value: unknown): value is FullReport => {
      if (!value || typeof value !== "object") return false;
      const r = value as FullReport;
      return r.id === id && Array.isArray(r.scores) && r.scores.length > 0 &&
        r.scores.every(s => typeof s.reason === "string") && !!r.profile;
    };
    const s = loadSession()?.report;
    const real = s?.id === id ? s : loadReport(id);
    if (valid(real)) {
      setResolved({ id, report: real });
      return;
    }
    void (async () => {
      try {
        const remote = authEnabled && await currentSession() ? await memoryApi.report(id) : null;
        if (!cancelled) setResolved({ id, report: valid(remote) ? remote : null });
      } catch (error) {
        if (!cancelled) setResolved({ id, report: null,
          error: error instanceof ApiError && error.status === 404 ? undefined : "The saved report could not be retrieved. Please retry." });
      }
    })();
    return () => { cancelled = true; };
  }, [params.id, isSample]);

  return (
    <div className="min-h-screen">
      <header className="no-print sticky top-0 z-40 border-b border-ink-200 bg-ink-50/85 backdrop-blur-md dark:border-ink-800 dark:bg-ink-950/85">
        <div className="mx-auto flex h-14 max-w-app items-center justify-between px-6">
          <Link href="/" aria-label="Aiventra home"><Logo size={22} /></Link>
          <div className="flex items-center gap-2">
            {report && (
              <Link href={`/pitch/${params.id}`} className="hidden sm:block">
                <Button size="sm" icon={<Mic size={13} />}>Take the mock pitch</Button>
              </Link>
            )}
            {/* The report is the most jargon-dense screen in the product and was
                the one screen with no way to look a word up. */}
            <HelpPanel />
            <ThemeToggle />
          </div>
        </div>
      </header>

      {report && <div className="no-print mx-auto flex max-w-app flex-wrap items-center justify-between gap-2 px-6 pt-5">
        <Link href="/dashboard" className="text-sm text-ink-600 underline underline-offset-4 dark:text-ink-400">My analyses</Link>
        <Link href={`/pitch/${encodeURIComponent(params.id)}`} className="sm:hidden text-sm font-medium text-ink-900 underline underline-offset-4 dark:text-ink-100">Mock pitch</Link>
      </div>}
      {report ? (
        <ReportBody report={report} reportKey={params.id} isSample={isSample} mode="founder" />
      ) : (
        <main className="mx-auto max-w-app px-6 py-20" role="status">
          <h1 className="text-h2">{loading ? "Loading report…" : "Report unavailable"}</h1>
          {!loading && (
            <>
              <p className="measure mt-4 text-sm text-ink-600 dark:text-ink-300">
                {resolved?.error ?? "This report was not found in this browser or account. Sign in to recover saved reports, or return to your analyses."}
                {hasLegacyWorkspace() && "Analyses made before the latest update are still in this browser: open My analyses and choose Import previous browser analyses."}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/dashboard"><Button>My analyses</Button></Link>
                {account.enabled && account.ready && !account.signedIn && <Link href="/login" onClick={() => rememberNext(`/report/${encodeURIComponent(params.id)}`)}><Button variant="secondary">Sign in</Button></Link>}
                {resolved?.error && <Button variant="secondary" onClick={() => window.location.reload()}>Retry</Button>}
              </div>
            </>
          )}
        </main>
      )}
    </div>
  );
}
