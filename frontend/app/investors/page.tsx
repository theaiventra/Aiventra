"use client";
import { Clock, Search } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAccount } from "@/components/AccountButton";
import { AppShell } from "@/components/AppShell";
import { StartupCard } from "@/components/market/StartupCard";
import {
  Button, Card, EmptyState, ErrorState, Field, Input, Label, Select, Skeleton, cn,
} from "@/components/ui";
import { ApiError } from "@/lib/api";
import {
  INVESTOR_TYPES, STAGE_LABEL, TIER_LABEL, marketApi,
  type Investor, type StartupCardData, type Tier,
} from "@/lib/marketplace";
import { authEnabled, rememberNext } from "@/lib/supabase";

const msg = (e: unknown) => (e instanceof ApiError ? e.message : String(e));

type Phase = "loading" | "signed_out" | "new" | "pending" | "approved" | "error";

export default function InvestorsPage() {
  const account = useAccount();
  const [phase, setPhase] = useState<Phase>("loading");
  const [me, setMe] = useState<Investor | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const { investor } = await marketApi.investorMe();
      setMe(investor);
      setPhase(!investor ? "new" : investor.approved ? "approved" : "pending");
    } catch (e) { setError(msg(e)); setPhase("error"); }
  }, []);

  useEffect(() => {
    if (!account.ready) return;
    if (!account.signedIn) { setPhase("signed_out"); return; }
    void load();
  }, [account.ready, account.signedIn, load]);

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

      <div className="mt-12">
        {!authEnabled && (
          <EmptyState title="Accounts are not set up yet" body="The investor area needs accounts on this deployment." />
        )}
        {authEnabled && phase === "loading" && <Skeleton className="h-48 w-full" />}
        {phase === "error" && error && <ErrorState body={error} onRetry={load} />}
        {phase === "signed_out" && (
          <Card className="max-w-xl p-7">
            <p className="text-h2 text-ink-950 dark:text-ink-50">Sign in to apply for access</p>
            <p className="mt-2 text-sm text-ink-600 dark:text-ink-400">
              Investor accounts are checked by the Aiventra team before they can see any startup.
            </p>
            <Link href="/login" onClick={() => rememberNext("/investors")} className="mt-5 inline-block">
              <Button size="lg">Sign in</Button>
            </Link>
          </Card>
        )}
        {phase === "new" && <Signup onDone={load} />}
        {phase === "pending" && me && <Pending me={me} onSaved={load} />}
        {phase === "approved" && <Directory />}
      </div>
    </AppShell>
  );
}

/* ================================================================ signup */

const STAGES = ["idea", "mvp", "revenue"];

function Signup({ onDone, initial }: { onDone: () => void; initial?: Investor }) {
  const [f, setF] = useState<Investor>(initial ?? { fullName: "", sectors: [], stages: [] });
  const [sectors, setSectors] = useState((initial?.sectors ?? []).join(", "));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (p: Partial<Investor>) => setF((x) => ({ ...x, ...p }));
  const stages = f.stages ?? [];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!f.fullName.trim()) { setErr("Your name is required."); return; }
    if (!f.linkedinUrl?.trim()) { setErr("Add your LinkedIn so we can check who you are."); return; }
    setBusy(true); setErr(null);
    try {
      await marketApi.saveInvestor({
        ...f, sectors: sectors.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20),
      });
      onDone();
    } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="max-w-2xl">
      <Card className="space-y-5 p-6 sm:p-7">
        <div>
          <p className="text-h2 text-ink-950 dark:text-ink-50">{initial ? "Your investor profile" : "Apply for investor access"}</p>
          <p className="mt-1 text-sm text-ink-600 dark:text-ink-400">
            We check every investor before they can see founders&rsquo; reports.
          </p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name"><Input value={f.fullName} onChange={(e) => set({ fullName: e.target.value })} maxLength={120} /></Field>
          <Field label="Firm or network" optional><Input value={f.firm ?? ""} onChange={(e) => set({ firm: e.target.value })} maxLength={160} /></Field>
          <Field label="Role" optional example="Partner"><Input value={f.role ?? ""} onChange={(e) => set({ role: e.target.value })} maxLength={120} /></Field>
          <Field label="Type">
            <Select value={f.investorType ?? ""} onChange={(e) => set({ investorType: e.target.value })}>
              <option value="">Choose…</option>
              {Object.entries(INVESTOR_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          <Field label="LinkedIn"><Input value={f.linkedinUrl ?? ""} onChange={(e) => set({ linkedinUrl: e.target.value })} maxLength={300} /></Field>
          <Field label="Email founders can reply to" optional hint="Defaults to your sign-in email.">
            <Input type="email" value={f.contactEmail ?? ""} onChange={(e) => set({ contactEmail: e.target.value })} maxLength={200} />
          </Field>
          <Field label="Sectors you invest in" optional example="FinTech, EdTech, SaaS">
            <Input value={sectors} onChange={(e) => setSectors(e.target.value)} maxLength={400} />
          </Field>
          <Field label="Typical cheque" optional example="₹10–50 lakh">
            <Input value={f.ticketSize ?? ""} onChange={(e) => set({ ticketSize: e.target.value })} maxLength={120} />
          </Field>
        </div>
        <div>
          <p className="text-sm font-medium text-ink-900 dark:text-ink-100">Stages</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {STAGES.map((s) => {
              const on = stages.includes(s);
              return (
                <button type="button" key={s} aria-pressed={on}
                  onClick={() => set({ stages: on ? stages.filter((x) => x !== s) : [...stages, s] })}
                  className={cn("rounded-full border px-3 py-1.5 text-sm transition-colors",
                    on ? "border-ink-950 bg-ink-950 text-white dark:border-ink-100 dark:bg-ink-100 dark:text-ink-950"
                       : "border-ink-300 text-ink-700 hover:border-ink-500 dark:border-ink-700 dark:text-ink-300")}>
                  {STAGE_LABEL[s]}
                </button>
              );
            })}
          </div>
        </div>
        {err && <ErrorState body={err} />}
        <Button type="submit" size="lg" loading={busy}>{initial ? "Save changes" : "Apply for access"}</Button>
      </Card>
    </form>
  );
}

function Pending({ me, onSaved }: { me: Investor; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  if (editing) return <Signup initial={me} onDone={() => { setEditing(false); onSaved(); }} />;
  return (
    <Card className="max-w-xl p-7">
      <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400"><Clock size={16} /> <Label className="!text-inherit">Waiting for approval</Label></div>
      <p className="mt-3 text-h2 text-ink-950 dark:text-ink-50">Thanks, {me.fullName.split(" ")[0]}.</p>
      <p className="mt-2 text-sm leading-relaxed text-ink-600 dark:text-ink-400">
        The Aiventra team checks every investor before they can see founders&rsquo; reports. You&rsquo;ll
        have access on this page as soon as you&rsquo;re approved.
      </p>
      <div className="mt-5"><Button variant="secondary" onClick={() => setEditing(true)}>Edit my details</Button></div>
    </Card>
  );
}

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
