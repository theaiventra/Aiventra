"use client";
import { useEffect, useState } from "react";
import { useAccount } from "@/components/AccountButton";
import { Button } from "@/components/ui";
import { reportSaveStatus, SAVE_EVENT, saveAssessmentToAccount, type SaveStatus } from "@/lib/account-save";
import { loadSession, loadPublicationSession } from "@/lib/api";

export function AccountSaveStatus({ reportId }: { reportId: string }) {
  const account = useAccount();
  const [status, setStatus] = useState<SaveStatus>("unknown");
  const [error, setError] = useState("");
  const [recoverable, setRecoverable] = useState(false);
  useEffect(() => {
    const sync = () => {
      setStatus(reportSaveStatus(reportId));
      const s = loadSession();
      const archived = loadPublicationSession(reportId);
      setRecoverable(s.report?.id === reportId || s.quick?.id === reportId || archived.report?.id === reportId || archived.quick?.id === reportId);
    };
    sync();
    window.addEventListener(SAVE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SAVE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [reportId, account.email]);
  if (!account.ready || !account.signedIn || status === "unknown" && !recoverable) return null;
  const retry = async () => {
    setError("");
    setStatus("saving");
    try { await saveAssessmentToAccount(reportId); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not save this report."); setStatus("failed"); }
  };
  return (
    <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-2 rounded border border-ink-200 px-4 py-3 text-sm dark:border-ink-800" role="status">
      <span className="text-ink-600 dark:text-ink-400">
        {status === "saved" ? "Saved to your account." : status === "saving" ? "Saving to your account…" : status === "failed" ? "Account save could not be confirmed. Your browser copy is still available." : "Account save has not been confirmed."}
        {error && <span className="block text-rose-700 dark:text-rose-400">{error}</span>}
      </span>
      {(status === "failed" || status === "unknown") && recoverable && <Button size="sm" variant="secondary" onClick={() => void retry()}>Save to account</Button>}
    </div>
  );
}
