"use client";
import { Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StartupCard } from "@/components/market/StartupCard";
import { EmptyState, ErrorState, Input, Label, Select, Skeleton, cn } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { STAGE_LABEL, TIER_LABEL, marketApi, type StartupCardData, type Tier } from "@/lib/marketplace";
import { SAMPLE_CARDS } from "@/lib/sample-cards";

const msg = (e: unknown) => (e instanceof ApiError ? e.message : String(e));

type Tab = "listed" | "sample";

/** The tab named in the address (?tab=sample), if any. */
function tabFromUrl(): Tab | null {
  if (typeof window === "undefined") return null;
  const t = new URLSearchParams(window.location.search).get("tab");
  return t === "sample" || t === "listed" ? t : null;
}

export default function InvestorsPage() {
  const [listed, setListed] = useState<StartupCardData[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab | null>(null);

  const load = useCallback(() => {
    setError(null);
    marketApi.browse().then((r) => setListed(r.startups)).catch((e) => setError(msg(e)));
  }, []);
  useEffect(() => { load(); }, [load]);

  // Open the tab the address asks for; otherwise the real listings, unless
  // there are none yet, in which case the samples.
  useEffect(() => {
    if (tab) return;
    const asked = tabFromUrl();
    if (asked) setTab(asked);
    else if (listed) setTab(listed.length > 0 ? "listed" : "sample");
    else if (error) setTab("listed");
  }, [tab, listed, error]);

  function choose(t: Tab) {
    setTab(t);
    try {
      const url = new URL(window.location.href);
      if (t === "sample") url.searchParams.set("tab", "sample"); else url.searchParams.delete("tab");
      window.history.replaceState(null, "", url.toString());
    } catch { /* the address is a nicety */ }
  }

  return (
    <AppShell wide>
      <Label>For investors</Label>
      <h1 className="mt-4 text-display font-medium text-ink-950 dark:text-ink-50">
        Founders who have been through the grill
      </h1>
      <p className="measure mt-3 text-base text-ink-600 dark:text-ink-400">
        Every startup here has done a full Aiventra interview. Browse by tier and sector, then open
        the founder&rsquo;s profile, the startup&rsquo;s profile and the full report.
      </p>

      <div role="tablist" aria-label="Which startups" className="mt-10 flex gap-6 border-b border-ink-200/70 dark:border-ink-800">
        <TabButton active={tab === "listed"} onClick={() => choose("listed")}
          count={listed ? listed.length : null}>Listed startups</TabButton>
        <TabButton active={tab === "sample"} onClick={() => choose("sample")}
          count={SAMPLE_CARDS.length}>Sample startups</TabButton>
      </div>

      <div className="mt-8">
        {tab === "sample" && (
          <>
            <p className="measure mb-6 text-sm leading-relaxed text-ink-600 dark:text-ink-400">
              Five made-up startups in five of India&rsquo;s fastest-growing sectors, so you can see what a full
              listing and report look like. The companies and founders are fictional; the market figures and
              competitors in each report are real and linked to their sources.
            </p>
            <Directory cards={SAMPLE_CARDS} hrefFor={(c) => `/investors/sample/${c.startupId.replace(/^sample-/, "")}`} sample />
          </>
        )}
        {tab === "listed" && (
          error ? <ErrorState body={error} onRetry={load} />
            : !listed ? <Loading />
            : listed.length === 0 ? (
              <EmptyState title="No startups listed yet"
                body="Founders appear here once they publish. Meanwhile, the Sample startups tab shows what a listing looks like." />
            ) : <Directory cards={listed} hrefFor={(c) => `/investors/${c.startupId}`} />
        )}
        {tab === null && <Loading />}
      </div>
    </AppShell>
  );
}

function TabButton({ active, onClick, count, children }: {
  active: boolean; onClick: () => void; count: number | null; children: React.ReactNode;
}) {
  return (
    <button type="button" role="tab" aria-selected={active} onClick={onClick}
      className={cn(
        "-mb-px flex items-center gap-2 border-b-2 pb-3 text-sm font-medium transition-colors",
        active
          ? "border-ink-950 text-ink-950 dark:border-ink-100 dark:text-ink-50"
          : "border-transparent text-ink-500 dark:text-ink-400 hover:text-ink-900 dark:hover:text-ink-100"
      )}>
      {children}
      {count !== null && (
        <span className="num rounded-full bg-ink-950/[0.05] px-2 py-px text-xs tabular-nums text-ink-600 dark:bg-white/[0.06] dark:text-ink-400">
          {count}
        </span>
      )}
    </button>
  );
}

function Loading() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {[0, 1, 2].map((i) => <Skeleton key={i} className="h-56 w-full" />)}
    </div>
  );
}

const STAGES = ["idea", "mvp", "revenue"];

/* ================================================================ directory */

function Directory({ cards, hrefFor, sample = false }: {
  cards: StartupCardData[]; hrefFor: (c: StartupCardData) => string; sample?: boolean;
}) {
  const [q, setQ] = useState("");
  const [sector, setSector] = useState("");
  const [stage, setStage] = useState("");
  const [tier, setTier] = useState("");
  const [raisingOnly, setRaisingOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  const sectors = useMemo(() => [...new Set(cards.map((c) => c.sector).filter(Boolean))].sort(), [cards]);
  const shown = useMemo(() => cards.filter((c) => {
    if (sector && c.sector !== sector) return false;
    if (stage && c.stage !== stage) return false;
    if (tier && String(c.tier) !== tier) return false;
    if (raisingOnly && !c.raising) return false;
    if (verifiedOnly && !c.tractionVerified) return false;
    if (q.trim()) {
      const hay = `${c.name} ${c.oneLiner} ${c.sector} ${c.city} ${c.founder.name}`.toLowerCase();
      if (!hay.includes(q.trim().toLowerCase())) return false;
    }
    return true;
  }), [cards, sector, stage, tier, raisingOnly, verifiedOnly, q]);

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
          <Input aria-label="Search startups" placeholder="Search name, sector, city, founder"
            value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
        </div>
        <div className="w-44"><Select aria-label="Tier" value={tier} onChange={(e) => setTier(e.target.value)}>
          <option value="">All tiers</option>
          {([1, 2, 3] as Tier[]).map((t) => <option key={t} value={t}>{TIER_LABEL[t]}</option>)}
        </Select></div>
        <div className="w-40"><Select aria-label="Sector" value={sector} onChange={(e) => setSector(e.target.value)}>
          <option value="">All sectors</option>
          {sectors.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select></div>
        <div className="w-40"><Select aria-label="Stage" value={stage} onChange={(e) => setStage(e.target.value)}>
          <option value="">All stages</option>
          {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
        </Select></div>
        <label className="flex cursor-pointer items-center gap-2 py-2 text-sm text-ink-800 dark:text-ink-200">
          <input type="checkbox" checked={raisingOnly} onChange={(e) => setRaisingOnly(e.target.checked)}
            className="h-4 w-4 accent-ink-950 dark:accent-ink-100" />
          Raising now
        </label>
        <label className="flex cursor-pointer items-center gap-2 py-2 text-sm text-ink-800 dark:text-ink-200">
          <input type="checkbox" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)}
            className="h-4 w-4 accent-ink-950 dark:accent-ink-100" />
          Revenue verified
        </label>
      </div>

      <p className="mt-6 text-sm text-ink-500 dark:text-ink-400">
        {shown.length} of {cards.length} {sample ? "sample " : ""}startup{cards.length === 1 ? "" : "s"} · strongest readiness first
      </p>

      {shown.length === 0 ? (
        <p className="mt-10 text-sm text-ink-600 dark:text-ink-400">Nothing matches those filters.</p>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((c) => <StartupCard key={c.startupId} data={c} href={hrefFor(c)} sample={sample} />)}
        </div>
      )}
    </div>
  );
}
