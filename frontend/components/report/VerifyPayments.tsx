"use client";
import { BadgeCheck, Clock, FileUp, Lock, ShieldCheck, XCircle, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAccount } from "@/components/AccountButton";
import { saveReportToAccount } from "@/components/report/PublishBanner";
import { Button, Chip, cn } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { shortDate } from "@/lib/marketplace";
import { rememberNext } from "@/lib/supabase";
import { MAX_PROOF_MB, checkPdf, latestProof, sendProof, type RevenueProof } from "@/lib/verification";

/**
 * Right under "Show it to investors" on a finished report: prove the revenue
 * is real. Two ways, side by side — upload a PDF (works now) and connect
 * Razorpay (coming soon). Investors then see "Revenue verified" or "Not
 * verified" on every listing.
 */
export function VerifyPayments({ reportKey }: { reportKey: string }) {
  const router = useRouter();
  const account = useAccount();
  const input = useRef<HTMLInputElement>(null);
  const [proof, setProof] = useState<RevenueProof | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!account.ready) return;
    if (!account.signedIn) { setProof(null); return; }
    latestProof().then(setProof).catch(() => setProof(null));
  }, [account.ready, account.signedIn]);

  function pick() {
    setErr(null);
    if (!account.signedIn) {
      rememberNext(`/report/${encodeURIComponent(reportKey)}`);
      router.push("/login");
      return;
    }
    input.current?.click();
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErr(null);
    const problem = await checkPdf(file);
    if (problem) { setErr(problem); return; }
    setBusy(true);
    try {
      const startupId = await saveReportToAccount(reportKey);
      setProof(await sendProof(file, startupId ?? null));
    } catch (ex) {
      setErr(ex instanceof ApiError || ex instanceof Error ? ex.message : "Could not send the file. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const verified = proof?.status === "verified";

  return (
    <section aria-labelledby="verify-payments" className={cn(
      "no-print mb-10 rounded-xl border p-5 sm:p-6",
      verified
        ? "border-emerald-600/30 bg-emerald-50/70 dark:border-emerald-400/30 dark:bg-emerald-500/10"
        : "border-ink-200/80 bg-white/70 dark:border-ink-800 dark:bg-ink-900/40"
    )}>
      <div className="flex items-start gap-3">
        <span className={cn(
          "mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full text-white",
          verified ? "bg-emerald-600" : "bg-ink-950 dark:bg-ink-100 dark:text-ink-950"
        )}>
          {verified ? <BadgeCheck size={16} /> : <ShieldCheck size={16} />}
        </span>
        <div className="min-w-0">
          <h2 id="verify-payments" className="text-h3 font-medium text-ink-950 dark:text-ink-50">
            {verified ? "Payments verified" : "Verify your payments"}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-ink-600 dark:text-ink-400">
            {verified
              ? "Investors see “Revenue verified” on your listing."
              : "Investors trust numbers they can check. Show us the money your customers have paid you, and your listing shows “Revenue verified” instead of “Not verified”."}
          </p>
        </div>
      </div>

      {!verified && (
        <>
          <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
            {/* upload a PDF */}
            <div className="flex flex-col rounded-lg border border-ink-200/80 bg-white p-4 dark:border-ink-800 dark:bg-ink-950/40">
              <div className="flex items-center gap-2">
                <FileUp size={16} className="text-ink-700 dark:text-ink-300" />
                <p className="text-sm font-medium text-ink-950 dark:text-ink-50">Upload PDF</p>
              </div>
              <ProofState proof={proof} />
              <div className="mt-auto pt-4">
                <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only"
                  aria-label="Choose a PDF to upload" onChange={onFile} tabIndex={-1} />
                <Button size="sm" loading={busy} disabled={!account.enabled || proof === undefined}
                  icon={<FileUp size={13} />} onClick={pick}>
                  {!account.signedIn && account.ready ? "Sign in to upload"
                    : proof?.status === "pending" ? "Send a different file"
                    : proof?.status === "rejected" ? "Upload a new PDF" : "Upload PDF"}
                </Button>
              </div>
            </div>

            {/* Razorpay, coming soon */}
            <div className="flex flex-col rounded-lg border border-dashed border-ink-300/80 p-4 dark:border-ink-700">
              <div className="flex flex-wrap items-center gap-2">
                <Zap size={16} className="text-ink-500" />
                <p className="text-sm font-medium text-ink-950 dark:text-ink-50">Connect Razorpay</p>
                <Chip className="bg-accent-500/10 text-accent-700 dark:bg-accent-400/10 dark:text-accent-300">Coming soon</Chip>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-600 dark:text-ink-400">
                Verify straight from your Razorpay account. No files to upload.
              </p>
              <div className="mt-auto pt-4">
                <Button size="sm" variant="secondary" disabled icon={<Zap size={13} />}>Connect Razorpay</Button>
              </div>
            </div>
          </div>

          {err && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-400">{err}</p>}

          <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-ink-500">
            <Lock size={12} className="mt-0.5 shrink-0" />
            <span>
              Only the Aiventra team can open your file. Investors see the badge, never the document. You can
              black out account numbers. Not earning yet? Skip this and come back once customers pay you.
            </span>
          </p>
        </>
      )}
    </section>
  );
}

/** What has happened to the last file sent, inside the upload option. */
function ProofState({ proof }: { proof: RevenueProof | null | undefined }) {
  if (proof?.status === "pending") {
    return (
      <div className="mt-2 flex items-start gap-2 text-sm leading-relaxed text-ink-700 dark:text-ink-300">
        <Clock size={14} className="mt-1 shrink-0 text-amber-600" />
        <p>
          <span className="font-medium">Under review.</span>{" "}
          {proof.fileName ? `${proof.fileName}, sent ${shortDate(proof.createdAt)}. ` : ""}
          We check it by hand, then mark your listing verified.
        </p>
      </div>
    );
  }
  if (proof?.status === "rejected") {
    return (
      <div className="mt-2 flex items-start gap-2 text-sm leading-relaxed text-ink-700 dark:text-ink-300">
        <XCircle size={14} className="mt-1 shrink-0 text-rose-600" />
        <p>
          <span className="font-medium">We couldn&rsquo;t verify {proof.fileName || "that file"}.</span>{" "}
          {proof.reviewNote || "Please send a clearer statement."}
        </p>
      </div>
    );
  }
  return (
    <p className="mt-2 text-sm leading-relaxed text-ink-600 dark:text-ink-400">
      A bank statement or payment-gateway report (Razorpay, Stripe, PayU, Cashfree) showing customer
      payments from the last 3–6 months. PDF, up to {MAX_PROOF_MB} MB.
    </p>
  );
}
