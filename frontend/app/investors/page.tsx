"use client";
import { Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StartupCard } from "@/components/market/StartupCard";
import { EmptyState, ErrorState, Input, Label, Select, Skeleton } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { STAGE_LABEL, TIER_LABEL, marketApi, type StartupCardData, type Tier } from "@/lib/marketplace";

const msg = (e: unknown) => (e instanceof ApiError ? e.message : String(e));

export default function InvestorsPage() {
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
      <div className="mt-12"><Directory /></div>
    </AppShell>
  );
}

const STAGES = ["idea", "mvp", "revenue"];

/* ================================================================ directory */

function Directory() {
  const [cards, setCards] = useState<StartupCardData[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [sector, setSector] = useState("");
  const [stage, setStage] = useState("");
  const [tier, setTier] = useState("");
  const [raisingOnly, setRaisingOnly] = useState(false);

  const load = useCallback(() => {
    setError(null);
    marketApi.browse().then((r) => setCards(r.startups)).catch((e) => setError(msg(e)));
  }, []);
  useEffect(() => { load(); }, [load]);

  const sectors = useMemo(() => [...new Set((cards ?? []).map((c) => c.sector).filter(Boolean))].sort(), [cards]);
  const shown = useMemo(() => (cards ?? []).filter((c) => {
    if (sector && c.sector !== sector) return false;
    if (stage && c.stage !== stage) return false;
    if (tier && String(c.tier) !== tier) return false;
    if (raisingOnly && !c.raising) return false;
    if (q.trim()) {
      const hay = `${c.name} ${c.oneLiner} ${c.sector} ${c.city} ${c.founder.name}`.toLowerCase();
      if (!hay.includes(q.trim().toLowerCase())) return false;
    }
    return true;
  }), [cards, sector, stage, tier, raisingOnly, q]);

  if (error) return <ErrorState body={error} onRetry={load} />;
  if (!cards) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-56 w-full" />)}
      </div>
    );
  }
  if (cards.length === 0) {
    return <EmptyState title="No startups listed yet" body="Founders appear here once they publish. Check back soon." />;
  }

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
      </div>

      <p className="mt-6 text-sm text-ink-500">
        {shown.length} of {cards.length} startup{cards.length === 1 ? "" : "s"} · strongest readiness first
      </p>

      {shown.length === 0 ? (
        <p className="mt-10 text-sm text-ink-600 dark:text-ink-400">Nothing matches those filters.</p>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((c) => <StartupCard key={c.startupId} data={c} href={`/investors/${c.startupId}`} />)}
        </div>
      )}
    </div>
  );
}
