"use client";
import { BadgeCheck, ExternalLink, Info, Linkedin, Send } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar, SampleChip, ScoreBadge, TierChip } from "@/components/market/StartupCard";
import { ReportBody } from "@/components/report/ReportBody";
import {
  Button, Card, Chip, Divider, ErrorState, Field, Input, Label, Textarea,
} from "@/components/ui";
import { ApiError } from "@/lib/api";
import {
  COMMITMENT_LABEL, INSTRUMENTS, LEGAL_STATUS, STAGE_LABEL,
  inr, marketApi, shortDate, type Investor, type StartupDetail,
} from "@/lib/marketplace";
import { rememberNext } from "@/lib/supabase";

/**
 * Everything an investor sees about one startup: the masthead, the founder's
 * profile, the startup's profile and the full report. Shared by real listings
 * and the sample startups; samples carry a banner and no intro button.
 */
export function StartupDetailView({ d, signedIn, sample = false }: {
  d: StartupDetail; signedIn: boolean; sample?: boolean;
}) {
  const { card, listing: l, founder: f } = d;
  return (
    <>
      {sample && <SampleBanner />}
      {/* masthead */}
      <section className="mt-8 flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-5">
          <Avatar src={l.logoUrl} name={l.name} size={64} square />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-display font-medium text-ink-950 dark:text-ink-50">{l.name}</h1>
              {sample && <SampleChip />}
            </div>
            <p className="measure mt-2 text-base text-ink-600 dark:text-ink-400">{l.oneLiner}</p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              <TierChip tier={card.tier} />
              {l.sector && <Chip>{l.sector}</Chip>}
              {l.stage && <Chip>{STAGE_LABEL[l.stage] ?? l.stage}</Chip>}
              {l.city && <Chip>{l.city}</Chip>}
              {l.raising && <Chip tone="caution">Raising{l.raiseAmountInr ? ` ${inr(l.raiseAmountInr)}` : ""}</Chip>}
              {l.dpiitRecognised && <Chip>DPIIT recognised</Chip>}
              {card.tractionVerified
                ? <Chip tone="good"><BadgeCheck size={11} /> Revenue verified</Chip>
                : <Chip>Revenue not verified</Chip>}
            </div>
            <div className="mt-4 flex flex-wrap gap-4 text-sm">
              <ExtLink href={l.website}>Website</ExtLink>
              <ExtLink href={l.demoUrl}>Demo</ExtLink>
              <ExtLink href={l.deckUrl}>Pitch deck</ExtLink>
            </div>
          </div>
        </div>
        <div className="shrink-0 lg:text-right">
          <ScoreBadge overall={card.overall} size="lg" />
          <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">Aiventra readiness{card.reportDate ? ` · ${shortDate(card.reportDate)}` : ""}</p>
        </div>
      </section>

      {!sample && (
        <Intro startupId={card.startupId} sent={d.introSent} founderName={f?.fullName ?? ""} signedIn={signedIn} />
      )}

      {/* the two profiles */}
      <section className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <Card className="h-fit p-6">
          <Label>Founder</Label>
          <div className="mt-4 flex items-center gap-3">
            <Avatar src={f?.photoUrl} name={f?.fullName || "Founder"} size={52} />
            <div className="min-w-0">
              <p className="text-h3 font-medium text-ink-950 dark:text-ink-50">{f?.fullName || "Founder"}</p>
              <p className="text-sm text-ink-500 dark:text-ink-400">{[f?.role, f?.city].filter(Boolean).join(" · ")}</p>
            </div>
          </div>
          {f?.linkedinUrl && (
            <a href={f.linkedinUrl} target="_blank" rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 text-sm text-accent-600 hover:underline dark:text-accent-400">
              <Linkedin size={14} /> LinkedIn
            </a>
          )}
          <div className="mt-5 flex flex-wrap gap-1.5">
            {f?.commitment && <Chip>{COMMITMENT_LABEL[f.commitment]}{f.commitment === "student" && f.graduationYear ? ` · ${f.graduationYear}` : ""}</Chip>}
            {f?.yearsInDomain !== null && f?.yearsInDomain !== undefined && <Chip>{f.yearsInDomain} yr in this industry</Chip>}
            {(f?.skills ?? []).map((s) => <Chip key={s}>{s}</Chip>)}
          </div>
          <dl className="mt-6 space-y-4">
            <Row label="Why this founder" value={f?.whyMe} />
            <Row label="Education" value={f?.education} />
            <Row label="Experience" value={f?.experience} />
            <Row label="Previous startups" value={f?.previousStartups} />
            <Row label="Co-founders" value={l.cofounders} />
            <Row label="Team size" value={l.teamSize ? String(l.teamSize) : ""} />
            <Row label="Advisors" value={l.advisors} />
          </dl>
        </Card>

        <Card className="p-6">
          <Label>Startup</Label>
          <div className="mt-4 grid grid-cols-1 gap-x-10 gap-y-6 md:grid-cols-2">
            <Group title="The story">
              <Row label="Problem" value={l.problem} />
              <Row label="Solution" value={l.solution} />
              <Row label="Customer" value={l.targetCustomer} />
              <Row label="Why now" value={l.whyNow} />
            </Group>
            <Group title="Traction" badge={card.tractionVerified
              ? <Chip tone="good"><BadgeCheck size={11} /> Revenue verified</Chip>
              : <Chip>Not verified</Chip>}>
              <Row label="Users" value={num(l.usersCount)} />
              <Row label="Paying customers" value={num(l.payingCustomers)} />
              <Row label="Monthly revenue" value={l.monthlyRevenueInr !== null && l.monthlyRevenueInr !== undefined ? inr(l.monthlyRevenueInr) : ""} />
              <Row label="Growth" value={l.growthNote} />
              <Row label="Live today" value={l.productStatus} />
            </Group>
            <Group title="Business model">
              <Row label="Type" value={l.businessType} />
              <Row label="How it makes money" value={l.revenueModel} />
              <Row label="Pricing" value={l.pricing} />
            </Group>
            <Group title="Fundraising">
              <Row label="Raising now" value={l.raising ? `Yes${l.raiseAmountInr ? `, ${inr(l.raiseAmountInr)}` : ""}${l.instrument ? ` via ${INSTRUMENTS[l.instrument] ?? l.instrument}` : ""}` : "No"} />
              <Row label="Use of funds" value={l.useOfFunds} />
              <Row label="Raised so far" value={l.raisedSoFarInr ? inr(l.raisedSoFarInr) : ""} />
              <Row label="Current investors" value={l.currentInvestors} />
              <Row label="Grants and incubators" value={l.grants} />
              <Row label="Asks beyond money" value={l.asks} />
            </Group>
            <Group title="Company">
              <Row label="Legal status" value={l.legalStatus ? LEGAL_STATUS[l.legalStatus] ?? l.legalStatus : ""} />
              <Row label="Founded" value={l.foundedOn ? shortDate(l.foundedOn) : ""} />
            </Group>
          </div>
        </Card>
      </section>

      {/* the full report */}
      <section className="mt-16">
        <Divider />
        <div className="mt-10">
          <Label>Full Aiventra report</Label>
          <p className="mt-2 text-sm text-ink-500 dark:text-ink-400">
            {sample
              ? "A sample report, laid out exactly as investors see real ones. The company is invented; the market figures and competitors are real and linked to their sources."
              : card.reportIntegrity === "verified"
                ? "Server signature verified. The report content matches the generated version; founder claims are not independently audited."
                : card.reportIntegrity === "invalid"
                  ? "The report signature could not be verified. The assessment has been withheld."
                  : "Written by Aiventra from the founder\u2019s interview. Founder claims are not independently audited."}
          </p>
        </div>
        {d.report?.scores?.length ? (
          <ReportBody report={d.report} reportKey={card.startupId} mode="investor" embedded />
        ) : (
          <p className="mt-6 text-sm text-ink-600 dark:text-ink-400">The report is not available.</p>
        )}
      </section>

      <p className="pb-16 text-xs text-ink-400">
        {sample
          ? "Sample startup: a fictional company made by Aiventra for illustration. It is not raising money and cannot be contacted."
          : "Aiventra does not handle money or shares and does not recommend investments. Do your own diligence."}
      </p>
    </>
  );
}

/**
 * Asking to meet the founder. Browsing needs no account; this does, so the
 * founder knows who is asking. The first time, it also asks for a name and how
 * to reach you; after that it remembers.
 */
function Intro({ startupId, sent, founderName, signedIn }: {
  startupId: string; sent: boolean; founderName: string; signedIn: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [me, setMe] = useState<Investor | null | undefined>(undefined);
  const [who, setWho] = useState({ fullName: "", firm: "", linkedinUrl: "", contactEmail: "" });
  const [done, setDone] = useState(sent);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { setDone(sent); }, [sent]);
  useEffect(() => {
    if (!open || !signedIn || me !== undefined) return;
    marketApi.investorMe().then((r) => setMe(r.investor)).catch(() => setMe(null));
  }, [open, signedIn, me]);

  async function send() {
    if (!me && !who.fullName.trim()) { setErr("Add your name so the founder knows who is asking."); return; }
    setBusy(true); setErr(null);
    try {
      await marketApi.intro({ startupId, message, ...(me ? {} : who) });
      setDone(true); setOpen(false);
    } catch (e) { setErr(e instanceof ApiError ? e.message : String(e)); } finally { setBusy(false); }
  }

  if (done) {
    return (
      <Card className="mt-8 flex items-center gap-3 p-5">
        <BadgeCheck size={18} className="text-emerald-600 dark:text-emerald-400" />
        <p className="text-sm text-ink-800 dark:text-ink-200">
          Intro requested. {founderName || "The founder"} sees your name and how to reach you, and replies if interested.
        </p>
      </Card>
    );
  }
  if (!open) {
    return (
      <div className="mt-8">
        <Button size="lg" variant="accent" icon={<Send size={15} />} onClick={() => setOpen(true)}>Request an intro</Button>
      </div>
    );
  }
  if (!signedIn) {
    return (
      <Card className="mt-8 max-w-2xl p-5">
        <p className="text-sm text-ink-700 dark:text-ink-300">
          Sign in to request an intro, so {founderName || "the founder"} knows who is asking. Browsing stays open without an account.
        </p>
        <div className="mt-4 flex gap-2">
          <Link href="/login" onClick={() => rememberNext(`/investors/${startupId}`)}><Button>Sign in</Button></Link>
          <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
        </div>
      </Card>
    );
  }
  return (
    <Card className="mt-8 max-w-2xl space-y-4 p-5">
      <p className="text-sm text-ink-700 dark:text-ink-300">
        {founderName || "The founder"} sees your name, how to reach you and this note, and replies by email if interested.
      </p>
      {me === null && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Your name"><Input value={who.fullName} maxLength={120} onChange={(e) => setWho({ ...who, fullName: e.target.value })} /></Field>
          <Field label="Firm or network" optional><Input value={who.firm} maxLength={160} onChange={(e) => setWho({ ...who, firm: e.target.value })} /></Field>
          <Field label="LinkedIn" optional><Input value={who.linkedinUrl} maxLength={300} onChange={(e) => setWho({ ...who, linkedinUrl: e.target.value })} /></Field>
          <Field label="Email to reply to" optional hint="Defaults to your sign-in email.">
            <Input type="email" value={who.contactEmail} maxLength={200} onChange={(e) => setWho({ ...who, contactEmail: e.target.value })} />
          </Field>
        </div>
      )}
      <Textarea rows={3} maxLength={1000} placeholder="Why you'd like to talk (optional)"
        value={message} onChange={(e) => setMessage(e.target.value)} />
      {err && <ErrorState body={err} />}
      <div className="flex gap-2">
        <Button loading={busy} disabled={me === undefined} icon={<Send size={14} />} onClick={send}>Send request</Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </Card>
  );
}

function num(n: number | null | undefined) {
  return n === null || n === undefined ? "" : n.toLocaleString("en-IN");
}

function ExtLink({ href, children }: { href?: string | null; children: React.ReactNode }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-accent-600 hover:underline dark:text-accent-400">
      {children} <ExternalLink size={12} />
    </a>
  );
}

function Group({ title, badge, children }: { title: string; badge?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-ink-950 dark:text-ink-50">{title}</p>
        {badge}
      </div>
      <dl className="mt-3 space-y-3">{children}</dl>
    </div>
  );
}

/** A label and its value. Empty values are left out rather than shown as "—". */
function Row({ label, value }: { label: string; value?: string | null }) {
  if (!value || !String(value).trim()) return null;
  return (
    <div>
      <dt className="text-xs text-ink-500 dark:text-ink-400">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line text-sm leading-relaxed text-ink-800 dark:text-ink-200">{value}</dd>
    </div>
  );
}

function SampleBanner() {
  return (
    <div role="note" className="mt-6 flex items-start gap-3 rounded-xl border border-accent-600/30 bg-accent-50/70 p-4 dark:border-accent-400/30 dark:bg-accent-500/10">
      <Info size={16} className="mt-0.5 shrink-0 text-accent-600 dark:text-accent-400" />
      <p className="text-sm leading-relaxed text-ink-800 dark:text-ink-200">
        <span className="font-medium">Sample startup.</span> Aiventra made up this company and its founders to show
        what a listing and a full report look like. It is not a real company, and intros are switched off. The market
        figures and competitor details in the report are real and link to their sources.
      </p>
    </div>
  );
}
