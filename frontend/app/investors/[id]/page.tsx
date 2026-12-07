"use client";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAccount } from "@/components/AccountButton";
import { SiteNav } from "@/components/SiteNav";
import { StartupDetailView } from "@/components/market/StartupDetailView";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { marketApi, type StartupDetail } from "@/lib/marketplace";

export default function StartupPage({ params }: { params: { id: string } }) {
  const account = useAccount();
  const [d, setD] = useState<StartupDetail | null>(null);
  const [error, setError] = useState<{ status: number; text: string } | null>(null);

  const load = useCallback(() => {
    setError(null);
    marketApi.startup(params.id).then(setD).catch((e) =>
      setError({ status: e instanceof ApiError ? e.status : 0, text: e instanceof ApiError ? e.message : String(e) }));
  }, [params.id]);

  // Public: load as soon as we know whether there is a session (the token, if
  // any, only matters for "intro already sent").
  useEffect(() => {
    if (account.ready) load();
  }, [account.ready, load]);

  return (
    <div className="min-h-screen">
      <SiteNav wide />
      <div className="mx-auto max-w-wide px-6 py-10 lg:px-10">
        <Link href="/investors" className="inline-flex items-center gap-1.5 text-sm text-ink-500 hover:text-ink-900 dark:hover:text-ink-100">
          <ArrowLeft size={14} /> All startups
        </Link>

        {error && (
          <div className="mt-10">
            {error.status === 404 ? (
              <EmptyState title="Not listed" body="This startup is not listed, or the founder has unpublished it." />
            ) : (
              <ErrorState body={error.text} onRetry={load} />
            )}
          </div>
        )}

        {!d && !error && (
          <div className="mt-10 space-y-4"><Skeleton className="h-40 w-full" /><Skeleton className="h-96 w-full" /></div>
        )}

        {d && <StartupDetailView d={d} signedIn={account.signedIn} />}
      </div>
    </div>
  );
}
