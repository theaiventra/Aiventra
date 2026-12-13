"use client";
import { Check, Linkedin, Mail } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAccount } from "@/components/AccountButton";
import { AppShell } from "@/components/AppShell";
import { StartupCard } from "@/components/market/StartupCard";
import {
  Button, Card, Chip, Divider, EmptyState, ErrorState, Field, Input, Label, Select, Skeleton,
  Textarea, cn,
} from "@/components/ui";
import { ApiError } from "@/lib/api";
import {
  BUSINESS_TYPES, COMMITMENT_LABEL, INSTRUMENTS, LEGAL_STATUS, SKILLS, STAGE_LABEL,
  marketApi, shortDate,
  type FounderOverview, type FounderProfile, type FounderStartup, type Listing,
} from "@/lib/marketplace";
import { authEnabled, rememberNext } from "@/lib/supabase";

const msg = (e: unknown) => (e instanceof ApiError ? e.message : String(e));

/** "" → null for number inputs, so clearing a field really clears it. */
const num = (v: string): number | null => (v.trim() === "" ? null : Number(v));
const str = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));

export default function FounderPage() {
  const account = useAccount();
  const [data, setData] = useState<FounderOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    marketApi.founder().then(setData).catch((e) => setError(msg(e)));
  }, []);

  useEffect(() => {
    if (account.ready && account.signedIn) load();
  }, [account.ready, account.signedIn, load]);

  if (!authEnabled) {
    return (
      <AppShell>
        <EmptyState title="Accounts are not set up yet"
          body="Founder profiles need accounts. Add the Supabase keys to this deployment first." />
      </AppShell>
    );
  }

  if (account.ready && !account.signedIn) {
    return (
      <AppShell>
        <EmptyState title="Sign in to create your founder profile"
          body="Your profile, your startup and your report are saved to your account. They appear on the investor page only after you publish."
          action={
            <Link href="/login" onClick={() => rememberNext("/founder")}>
              <Button size="lg">Sign in</Button>
            </Link>
          } />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <Label>Founder profile</Label>
      <h1 className="mt-4 text-display font-medium text-ink-950 dark:text-ink-50">Get found by investors</h1>
      <p className="measure mt-3 text-base text-ink-600 dark:text-ink-400">
        Three steps: tell investors who you are, describe your startup, then publish. Your card,
        your profiles and your full Aiventra report then appear on Aiventra&rsquo;s investor page,
        which anyone can open without an account. Nothing is shown until you publish, and you can
        unpublish at any time.
      </p>

      {error && <div className="mt-8"><ErrorState body={error} onRetry={load} /></div>}

      {!data && !error && (
        <div className="mt-10 space-y-4">
          <Skeleton className="h-40 w-full" /><Skeleton className="h-64 w-full" />
        </div>
      )}

      {data && (
        <div className="mt-12 space-y-16">
          <FounderForm initial={data.profile} onSaved={load} />

          <section>
            <StepHead n={2} title="Your startup" body="What investors see on your card and your startup page. Pre-filled from your interview." />
            {data.startups.length === 0 ? (
              <Card className="mt-6 p-7">
                <p className="text-h3 text-ink-950 dark:text-ink-50">No saved analysis yet</p>
                <p className="mt-2 text-sm text-ink-600 dark:text-ink-400">
                  Run a full analysis while signed in. Analyses run while signed out are only in that
                  browser and are not saved to your account.
                </p>
                <Link href="/onboarding" className="mt-5 inline-block"><Button>Start an analysis</Button></Link>
              </Card>
            ) : (
              <div className="mt-6 space-y-10">
                {data.startups.map((s) => (
                  <ListingEditor key={s.id} startup={s} founder={data.profile}
                    onSaved={load} />
                ))}
              </div>
            )}
          </section>

          <Intros data={data} />
        </div>
      )}
    </AppShell>
  );
}

function StepHead({ n, title, body }: { n: number; title: string; body: string }) {
  return (
    <div>
      <Label>Step {n}</Label>
      <h2 className="mt-3 text-h1 font-medium text-ink-950 dark:text-ink-50">{title}</h2>
      <p className="mt-2 text-sm text-ink-600 dark:text-ink-400">{body}</p>
    </div>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">{children}</div>;
}

function Saved({ at }: { at: number | null }) {
  if (!at) return null;
  return <span className="inline-flex items-center gap-1 text-sm text-emerald-700 dark:text-emerald-400"><Check size={14} /> Saved</span>;
}

/* ================================================================ step 1 */

function FounderForm({ initial, onSaved }: { initial: FounderProfile | null; onSaved: () => void }) {
  const [f, setF] = useState<FounderProfile>(initial ?? { fullName: "", skills: [] });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const set = (patch: Partial<FounderProfile>) => { setF((x) => ({ ...x, ...patch })); setSavedAt(null); };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f.fullName?.trim()) { setErr("Your name is required."); return; }
    setBusy(true); setErr(null);
    try {
      await marketApi.saveFounder({ ...f, skills: f.skills ?? [] });
      setSavedAt(Date.now());
      onSaved();
    } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  }

  const skills = f.skills ?? [];
  return (
    <section>
      <StepHead n={1} title="About you" body="Investors back people first. Be specific and honest." />
      <form onSubmit={save} className="mt-6">
        <Card className="space-y-5 p-6 sm:p-7">
          <Grid>
            <Field label="Full name"><Input value={f.fullName ?? ""} onChange={(e) => set({ fullName: e.target.value })} maxLength={120} /></Field>
            <Field label="Role" optional example="Founder & CEO"><Input value={f.role ?? ""} onChange={(e) => set({ role: e.target.value })} maxLength={120} /></Field>
            <Field label="City" optional><Input value={f.city ?? ""} onChange={(e) => set({ city: e.target.value })} maxLength={120} /></Field>
            <Field label="LinkedIn" optional example="linkedin.com/in/yourname"><Input value={f.linkedinUrl ?? ""} onChange={(e) => set({ linkedinUrl: e.target.value })} maxLength={300} /></Field>
            <Field label="Photo link" optional hint="A link to a square photo of you. Leave empty to show your initials.">
              <Input value={f.photoUrl ?? ""} onChange={(e) => set({ photoUrl: e.target.value })} maxLength={500} />
            </Field>
            <Field label="How much time you give it" optional>
              <Select value={f.commitment ?? ""} onChange={(e) => set({ commitment: (e.target.value || null) as FounderProfile["commitment"] })}>
                <option value="">Choose…</option>
                {Object.entries(COMMITMENT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            {f.commitment === "student" && (
              <Field label="Graduation year" optional>
                <Input type="number" value={str(f.graduationYear)} onChange={(e) => set({ graduationYear: num(e.target.value) })} />
              </Field>
            )}
            <Field label="Years in this industry" optional>
              <Input type="number" min={0} value={str(f.yearsInDomain)} onChange={(e) => set({ yearsInDomain: num(e.target.value) })} />
            </Field>
          </Grid>
          <Field label="Education" optional example="B.Tech CSE (AI & ML), VIT Chennai, 2029">
            <Input value={f.education ?? ""} onChange={(e) => set({ education: e.target.value })} maxLength={600} />
          </Field>
          <Field label="Experience" optional hint="Jobs, internships and projects that matter for this startup.">
            <Textarea rows={3} value={f.experience ?? ""} onChange={(e) => set({ experience: e.target.value })} maxLength={2000} />
          </Field>
          <Field label="Startups you've built before" optional hint="What you built and what happened, including the ones that failed.">
            <Textarea rows={2} value={f.previousStartups ?? ""} onChange={(e) => set({ previousStartups: e.target.value })} maxLength={2000} />
          </Field>
          <Field label="Why you, for this problem" optional example="I ran my family's kirana store for three years and did its payroll by hand.">
            <Textarea rows={3} value={f.whyMe ?? ""} onChange={(e) => set({ whyMe: e.target.value })} maxLength={1200} />
          </Field>
          <div>
            <p className="text-sm font-medium text-ink-900 dark:text-ink-100">Skills you bring</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {SKILLS.map((s) => {
                const on = skills.includes(s);
                return (
                  <button type="button" key={s} aria-pressed={on}
                    onClick={() => set({ skills: on ? skills.filter((x) => x !== s) : [...skills, s] })}
                    className={cn("rounded-full border px-3 py-1.5 text-sm transition-colors",
                      on ? "border-ink-950 bg-ink-950 text-white dark:border-ink-100 dark:bg-ink-100 dark:text-ink-950"
                         : "border-ink-300 text-ink-700 hover:border-ink-500 dark:border-ink-700 dark:text-ink-300")}>
                    {s}
                  </button>
                );
              })}
            </div>
          </div>
          {err && <ErrorState body={err} />}
          <div className="flex items-center gap-4">
            <Button type="submit" loading={busy}>Save founder profile</Button>
            <Saved at={savedAt} />
          </div>
        </Card>
      </form>
    </section>
  );
}

/* ================================================================ step 2 + 3 */

function startFrom(s: FounderStartup): Listing {
  return s.listing ?? {
    startupId: s.id, published: false,
    name: s.defaults.name, oneLiner: s.defaults.oneLiner, sector: s.defaults.sector,
    stage: s.defaults.stage, targetCustomer: s.defaults.targetCustomer,
    raising: false, dpiitRecognised: false,
  };
}

function ListingEditor({ startup, founder, onSaved }: {
  startup: FounderStartup; founder: FounderProfile | null; onSaved: () => void;
}) {
  const [l, setL] = useState<Listing>(() => startFrom(startup));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const set = (patch: Partial<Listing>) => { setL((x) => ({ ...x, ...patch })); setSavedAt(null); };
  const report = startup.latestReport;
  const live = Boolean(startup.listing?.published);

  const preview = useMemo(() => ({
    startupId: startup.id, name: l.name, oneLiner: l.oneLiner ?? "", logoUrl: l.logoUrl,
    sector: l.sector ?? "", stage: l.stage ?? "", city: l.city ?? "",
    raising: Boolean(l.raising), raiseAmountInr: l.raiseAmountInr,
    tractionVerified: Boolean(startup.listing?.tractionVerified),
    dpiitRecognised: Boolean(l.dpiitRecognised),
    overall: report?.overall ?? null, tier: report?.tier ?? null,
    headline: report?.headline ?? "", reportDate: report?.createdAt,
    founder: {
      name: founder?.fullName ?? "", photoUrl: founder?.photoUrl, role: founder?.role ?? "",
      commitment: founder?.commitment,
    },
  }), [l, report, founder, startup]);

  async function save(publish: boolean) {
    if (!l.name?.trim()) { setErr("The startup needs a name."); return; }
    setBusy(true); setErr(null);
    try {
      const saved = await marketApi.saveListing({ ...l, startupId: startup.id, published: publish });
      setL((x) => ({ ...x, published: saved.published }));
      setSavedAt(Date.now());
      onSaved();
    } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  }

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card className="space-y-8 p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-h2 font-medium text-ink-950 dark:text-ink-50">{startup.name}</p>
          {live ? <Chip tone="good">Published</Chip> : startup.listing ? <Chip>Draft</Chip> : <Chip>Not listed</Chip>}
        </div>

        <Block title="Basics">
          <Grid>
            <Field label="Startup name"><Input value={l.name} onChange={(e) => set({ name: e.target.value })} maxLength={120} /></Field>
            <Field label="Sector" example="FinTech"><Input value={l.sector ?? ""} onChange={(e) => set({ sector: e.target.value })} maxLength={120} /></Field>
          </Grid>
          <Field label="One line" hint="What you do, for whom."><Input value={l.oneLiner ?? ""} onChange={(e) => set({ oneLiner: e.target.value })} maxLength={600} /></Field>
          <Grid>
            <Field label="Stage">
              <Select value={l.stage ?? ""} onChange={(e) => set({ stage: e.target.value })}>
                <option value="">Choose…</option>
                {Object.entries(STAGE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            <Field label="Business type" optional>
              <Select value={l.businessType ?? ""} onChange={(e) => set({ businessType: e.target.value })}>
                <option value="">Choose…</option>
                {BUSINESS_TYPES.map((b) => <option key={b} value={b}>{b}</option>)}
              </Select>
            </Field>
            <Field label="Website" optional><Input value={l.website ?? ""} onChange={(e) => set({ website: e.target.value })} maxLength={300} /></Field>
            <Field label="Logo link" optional><Input value={l.logoUrl ?? ""} onChange={(e) => set({ logoUrl: e.target.value })} maxLength={500} /></Field>
            <Field label="City" optional><Input value={l.city ?? ""} onChange={(e) => set({ city: e.target.value })} maxLength={120} /></Field>
            <Field label="Founded" optional><Input type="date" value={l.foundedOn ?? ""} onChange={(e) => set({ foundedOn: e.target.value || null })} /></Field>
            <Field label="Legal status" optional>
              <Select value={l.legalStatus ?? ""} onChange={(e) => set({ legalStatus: e.target.value })}>
                <option value="">Choose…</option>
                {Object.entries(LEGAL_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            <Check2 label="DPIIT recognised" checked={Boolean(l.dpiitRecognised)} onChange={(v) => set({ dpiitRecognised: v })} />
          </Grid>
        </Block>

        <Block title="The story">
          <Field label="The problem" optional><Textarea rows={3} value={l.problem ?? ""} onChange={(e) => set({ problem: e.target.value })} maxLength={1500} /></Field>
          <Field label="Your solution" optional><Textarea rows={3} value={l.solution ?? ""} onChange={(e) => set({ solution: e.target.value })} maxLength={1500} /></Field>
          <Grid>
            <Field label="Target customer" optional><Input value={l.targetCustomer ?? ""} onChange={(e) => set({ targetCustomer: e.target.value })} maxLength={600} /></Field>
            <Field label="Why now" optional><Input value={l.whyNow ?? ""} onChange={(e) => set({ whyNow: e.target.value })} maxLength={1000} /></Field>
          </Grid>
        </Block>

        <Block title="Product">
          <Grid>
            <Field label="Demo link" optional hint="A video or the live product."><Input value={l.demoUrl ?? ""} onChange={(e) => set({ demoUrl: e.target.value })} maxLength={500} /></Field>
            <Field label="Pitch deck link" optional hint="Google Drive or similar, set to view-only."><Input value={l.deckUrl ?? ""} onChange={(e) => set({ deckUrl: e.target.value })} maxLength={500} /></Field>
          </Grid>
          <Field label="What is live today" optional><Input value={l.productStatus ?? ""} onChange={(e) => set({ productStatus: e.target.value })} maxLength={600} /></Field>
        </Block>

        <Block title="Traction" note="Shown to investors as self-reported unless Aiventra has checked it.">
          <Grid>
            <Field label="Users" optional><Input type="number" min={0} value={str(l.usersCount)} onChange={(e) => set({ usersCount: num(e.target.value) })} /></Field>
            <Field label="Paying customers" optional><Input type="number" min={0} value={str(l.payingCustomers)} onChange={(e) => set({ payingCustomers: num(e.target.value) })} /></Field>
            <Field label="Monthly revenue (₹)" optional><Input type="number" min={0} value={str(l.monthlyRevenueInr)} onChange={(e) => set({ monthlyRevenueInr: num(e.target.value) })} /></Field>
            <Field label="Growth" optional example="Revenue up 30% month on month since August"><Input value={l.growthNote ?? ""} onChange={(e) => set({ growthNote: e.target.value })} maxLength={600} /></Field>
          </Grid>
        </Block>

        <Block title="Business model">
          <Grid>
            <Field label="How you make money" optional><Input value={l.revenueModel ?? ""} onChange={(e) => set({ revenueModel: e.target.value })} maxLength={600} /></Field>
            <Field label="Pricing" optional><Input value={l.pricing ?? ""} onChange={(e) => set({ pricing: e.target.value })} maxLength={600} /></Field>
          </Grid>
        </Block>

        <Block title="Team">
          <Grid>
            <Field label="Team size" optional><Input type="number" min={1} value={str(l.teamSize)} onChange={(e) => set({ teamSize: num(e.target.value) })} /></Field>
            <Field label="Advisors and mentors" optional><Input value={l.advisors ?? ""} onChange={(e) => set({ advisors: e.target.value })} maxLength={1000} /></Field>
          </Grid>
          <Field label="Co-founders" optional hint="Names, roles, and who works on it full-time.">
            <Textarea rows={2} value={l.cofounders ?? ""} onChange={(e) => set({ cofounders: e.target.value })} maxLength={1000} />
          </Field>
        </Block>

        <Block title="Fundraising">
          <Check2 label="We are raising now" checked={Boolean(l.raising)} onChange={(v) => set({ raising: v })} />
          {l.raising && (
            <Grid>
              <Field label="Amount (₹)" optional><Input type="number" min={0} value={str(l.raiseAmountInr)} onChange={(e) => set({ raiseAmountInr: num(e.target.value) })} /></Field>
              <Field label="Instrument" optional>
                <Select value={l.instrument ?? ""} onChange={(e) => set({ instrument: e.target.value })}>
                  <option value="">Choose…</option>
                  {Object.entries(INSTRUMENTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </Select>
              </Field>
            </Grid>
          )}
          {l.raising && (
            <Field label="Use of funds" optional><Textarea rows={2} value={l.useOfFunds ?? ""} onChange={(e) => set({ useOfFunds: e.target.value })} maxLength={1000} /></Field>
          )}
          <Grid>
            <Field label="Raised so far (₹)" optional><Input type="number" min={0} value={str(l.raisedSoFarInr)} onChange={(e) => set({ raisedSoFarInr: num(e.target.value) })} /></Field>
            <Field label="Current investors" optional><Input value={l.currentInvestors ?? ""} onChange={(e) => set({ currentInvestors: e.target.value })} maxLength={600} /></Field>
            <Field label="Grants and incubators" optional><Input value={l.grants ?? ""} onChange={(e) => set({ grants: e.target.value })} maxLength={600} /></Field>
            <Field label="Asks beyond money" optional example="Intros to kirana distributors"><Input value={l.asks ?? ""} onChange={(e) => set({ asks: e.target.value })} maxLength={600} /></Field>
          </Grid>
        </Block>

        <Divider />

        <div>
          <Label>Step 3 · Publish</Label>
          {!report ? (
            <p className="mt-3 text-sm text-ink-600 dark:text-ink-400">
              Publishing needs a full analysis of this startup.{" "}
              <Link href="/onboarding" className="text-accent-600 underline-offset-4 hover:underline dark:text-accent-400">Run one</Link>, then come back.
            </p>
          ) : (
            <p className="mt-3 text-sm leading-relaxed text-ink-600 dark:text-ink-400">
              Publishing puts your card, your founder profile, this startup profile and your full
              report from {shortDate(report.createdAt)} on Aiventra&rsquo;s investor page. Anyone can
              open that page; no account is needed. A new analysis stays private until you explicitly
              publish it here. Investors can ask you for an intro; you choose whether to reply.
            </p>
          )}
          {err && <div className="mt-4"><ErrorState body={err} /></div>}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {live ? (
              <>
                <Button loading={busy} onClick={() => save(true)}>Publish latest report and changes</Button>
                <Button variant="secondary" disabled={busy} onClick={() => save(false)}>Unpublish</Button>
              </>
            ) : (
              <>
                <Button variant="accent" loading={busy} disabled={!report} onClick={() => save(true)}>Publish to investors</Button>
                <Button variant="secondary" disabled={busy} onClick={() => save(false)}>Save as draft</Button>
              </>
            )}
            <Saved at={savedAt} />
          </div>
        </div>
      </Card>

      <aside className="lg:sticky lg:top-24 lg:h-fit">
        <Label>What investors see</Label>
        <div className="mt-3"><StartupCard data={preview} /></div>
        {!founder?.fullName && (
          <p className="mt-3 text-xs text-ink-500 dark:text-ink-400">Save your founder profile above so your name shows.</p>
        )}
      </aside>
    </div>
  );
}

function Block({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-5">
      <legend className="label">{title}</legend>
      {note && <p className="-mt-2 text-xs text-ink-500 dark:text-ink-400">{note}</p>}
      {children}
    </fieldset>
  );
}

function Check2({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 self-end py-2 text-sm text-ink-900 dark:text-ink-100">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-ink-400 accent-ink-950 dark:accent-ink-100" />
      {label}
    </label>
  );
}

/* ================================================================ intros */

function Intros({ data }: { data: FounderOverview }) {
  return (
    <section>
      <Label>Investor interest</Label>
      <h2 className="mt-3 text-h1 font-medium text-ink-950 dark:text-ink-50">Intro requests</h2>
      {data.intros.length === 0 ? (
        <p className="mt-3 text-sm text-ink-600 dark:text-ink-400">
          None yet. When an investor asks to meet you, they appear here with how to reach them.
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {data.intros.map((i) => (
            <li key={i.id}>
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-h3 font-medium text-ink-950 dark:text-ink-50">
                      {i.investor?.fullName ?? "An investor"}
                      {i.investor?.firm && <span className="font-normal text-ink-500 dark:text-ink-400"> · {i.investor.firm}</span>}
                    </p>
                    <p className="text-xs text-ink-500 dark:text-ink-400">About {i.startupName} · {shortDate(i.createdAt)}</p>
                  </div>
                  <div className="flex gap-2">
                    {i.investor?.contactEmail && (
                      <a href={`mailto:${i.investor.contactEmail}?subject=${encodeURIComponent(`${i.startupName} — intro via Aiventra`)}`}>
                        <Button size="sm" icon={<Mail size={13} />}>Reply by email</Button>
                      </a>
                    )}
                    {i.investor?.linkedinUrl && (
                      <a href={i.investor.linkedinUrl} target="_blank" rel="noopener noreferrer">
                        <Button size="sm" variant="secondary" icon={<Linkedin size={13} />}>LinkedIn</Button>
                      </a>
                    )}
                  </div>
                </div>
                {i.message && <p className="mt-3 border-l-2 border-ink-300 pl-3 text-sm text-ink-700 dark:border-ink-700 dark:text-ink-300">{i.message}</p>}
              </Card>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-6 text-xs text-ink-500 dark:text-ink-400">
        Aiventra never handles money or shares. Any investment is agreed directly between you and the investor.
      </p>
    </section>
  );
}
