"use client";
import { ArrowRight, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAccount } from "@/components/AccountButton";
import { Button, cn } from "@/components/ui";
import { ApiError, loadSession, loadPublicationSession, memoryApi, savePublicationSession, saveSession } from "@/lib/api";
import { rememberNext } from "@/lib/supabase";

/**
 * Make sure the report just finished is saved to the signed-in account, and
 * return its startup id when known.
 *
 * Only the report from the interview just finished can be saved from here:
 * that is the one whose answers are still in this browser. A founder who was
 * signed out during the interview would otherwise have nothing to publish or
 * verify, and have to redo thirty questions.
 */
export async function saveReportToAccount(reportKey: string): Promise<string | undefined> {
  const current = loadSession();
  const active = current.report?.id === reportKey;
  const s = active ? current : loadPublicationSession(reportKey);
  if (s.report?.id === reportKey && s.profile && s.savedReportId !== reportKey) {
    const saved = await memoryApi.saveRun({
      profile: s.profile,
      checklist: s.checklist ?? [],
      depth: "full",
      report: s.report,
      startupId: s.startupId,
      questionsAsked: (s.transcript ?? []).length,
      finishedEarly: Boolean(s.finishedEarly),
    });
    if (saved?.startupId) {
      const update = { startupId: saved.startupId, savedReportId: reportKey };
      if (active && loadSession().report?.id === reportKey) saveSession(update);
      else savePublicationSession(reportKey, { ...s, ...update });
      return saved.startupId;
    }
  }
  return s.report?.id === reportKey ? s.startupId : undefined;
}

/**
 * The first thing a founder sees on a finished report: put it in front of
 * investors. One button, whatever state they are in:
 *
 *   signed out      → sign in, come back here, then carry on by themselves
 *   report unsaved  → save it to the account first (a founder who was signed
 *                     out during the interview would otherwise have nothing
 *                     to publish and have to redo thirty questions)
 *   saved           → straight to the profile page to publish
 */
export function PublishBanner({ reportKey }: { reportKey: string }) {
  const router = useRouter();
  const account = useAccount();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const resumed = useRef(false);

  const go = useCallback(async () => {
    setErr(null);
    if (!account.enabled) { router.push("/founder"); return; }
    if (!account.signedIn) {
      rememberNext(`/report/${encodeURIComponent(reportKey)}?publish=1`);
      router.push("/login");
      return;
    }
    setBusy(true);
    try {
      await saveReportToAccount(reportKey);
      router.push("/founder");
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Could not save your report. Try again.");
      setBusy(false);
    }
  }, [account.enabled, account.signedIn, reportKey, router]);

  // Back from signing in: carry on without a second click.
  useEffect(() => {
    if (resumed.current || !account.ready || !account.signedIn) return;
    if (typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("publish") !== "1") return;
    resumed.current = true;
    window.history.replaceState(null, "", window.location.pathname);
    void go();
  }, [account.ready, account.signedIn, go]);

  return (
    <div className={cn(
      "no-print mb-10 flex flex-col gap-4 rounded-xl border border-accent-600/30 bg-accent-50/70 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6",
      "dark:border-accent-400/30 dark:bg-accent-500/10"
    )}>
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-600 text-white">
          <Users size={16} />
        </span>
        <div className="min-w-0">
          <p className="text-h3 font-medium text-ink-950 dark:text-ink-50">Your report is ready. Show it to investors.</p>
          <p className="mt-1 text-sm leading-relaxed text-ink-600 dark:text-ink-400">
            Add a few details about you and your startup, then publish. Your profile and this report
            appear on Aiventra&rsquo;s investor page only after you press Publish.
          </p>
          {err && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">{err}</p>}
        </div>
      </div>
      <Button size="lg" variant="accent" loading={busy} onClick={go}
        icon={<ArrowRight size={15} />} className="shrink-0">
        {account.enabled && account.ready && !account.signedIn ? "Sign in to publish" : "Publish to investors"}
      </Button>
    </div>
  );
}
