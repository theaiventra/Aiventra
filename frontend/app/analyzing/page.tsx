"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, ErrorState, Eyebrow, Logo, ProcessingState } from "@/components/ui";
import { ANALYSIS_STAGES } from "@/lib/mock-data";
import { ApiError, api, loadSession, recordHistory, saveSession } from "@/lib/api";

export default function Analyzing() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (step >= ANALYSIS_STAGES.length - 1) return;
    const t = setTimeout(() => setStep((s) => s + 1), ANALYSIS_STAGES[step].ms);
    return () => clearTimeout(t);
  }, [step]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const s = loadSession();
    if (!s.profile || !s.transcript?.length) {
      setError("No interview found. Start from the beginning.");
      return;
    }
    api.buildReport(s.profile, s.transcript, s.checklist ?? [])
      .then((report) => {
        saveSession({ report });
        recordHistory(report);
        setStep(ANALYSIS_STAGES.length);
        setTimeout(() => router.push(`/report/${report.id}`), 400);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : String(e)));
  }, [router]);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="px-6 py-6"><Logo size={24} /></header>
      <div className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center px-6 pb-32">
        {error ? (
          <ErrorState
            title="Could not generate the report"
            body={error}
            onRetry={() => window.location.reload()}
          />
        ) : (
          <>
            <Eyebrow>Step 2 of 2</Eyebrow>
            <h1 className="mt-4 text-h1 font-medium text-stone-900 dark:text-stone-50">
              Analysing your startup
            </h1>
            <p className="mt-3 text-base text-stone-600 dark:text-stone-400">
              Each section is generated separately, then checked against what you actually said.
            </p>
            <div className="mt-9">
              <ProcessingState stages={ANALYSIS_STAGES} current={step} />
            </div>
            <p className="mt-9 text-sm text-stone-500 dark:text-stone-500">
              This usually takes 20 to 40 seconds.
            </p>
          </>
        )}
        {error && (
          <div className="mt-4">
            <Button variant="secondary" onClick={() => router.push("/onboarding")}>Start over</Button>
          </div>
        )}
      </div>
    </div>
  );
}
