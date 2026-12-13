"use client";
import { Mic } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { HelpPanel } from "@/components/Term";
import { ReportBody } from "@/components/report/ReportBody";
import { Button, Logo } from "@/components/ui";
import { loadReport, loadSession } from "@/lib/api";
import { FULL_REPORT } from "@/lib/report-mock";
import type { FullReport } from "@/lib/report-types";

export default function Report({ params }: { params: { id: string } }) {
  const isSample = params.id === FULL_REPORT.id;
  const [resolved, setResolved] = useState<{ id: string; report: FullReport | null } | null>(null);
  const report = isSample ? FULL_REPORT : resolved?.id === params.id ? resolved.report : null;
  const loading = !isSample && resolved?.id !== params.id;

  useEffect(() => {
    if (isSample) return;
    const s = loadSession()?.report as FullReport | undefined;
    const real = s?.id === params.id ? s : (loadReport(params.id) as FullReport | null);
    setResolved({
      id: params.id,
      report: real?.id === params.id && real.scores?.length ? real : null,
    });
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

      {report ? (
        <ReportBody report={report} reportKey={params.id} isSample={isSample} mode="founder" />
      ) : (
        <main className="mx-auto max-w-app px-6 py-20" role="status">
          <h1 className="text-h2">{loading ? "Loading report…" : "Report unavailable"}</h1>
          {!loading && (
            <>
              <p className="measure mt-4 text-sm text-ink-600 dark:text-ink-300">
                This report could not be found in this browser. Return to your analyses or start a new assessment.
              </p>
              <Link href="/dashboard" className="mt-6 inline-block"><Button>My analyses</Button></Link>
            </>
          )}
        </main>
      )}
    </div>
  );
}
