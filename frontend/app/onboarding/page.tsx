"use client";
import { ArrowRight, Check, Clock, Mic, MessageSquareQuote } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Divider, Label, Field, Input, Logo, Select, Textarea, cn } from "@/components/ui";
import { ThemeToggle } from "@/components/ThemeToggle";
import { HelpPanel } from "@/components/Term";
import { saveSession } from "@/lib/api";
import { DEMO_PROFILE } from "@/lib/mock-data";
import type { StartupProfile, Stage } from "@/lib/types";
import type { Depth } from "@/lib/report-types";

const EMPTY: StartupProfile = {
  name: "", oneLiner: "", industry: "", stage: "idea",
  targetCustomer: "", team: "", country: "",
};

export default function Onboarding() {
  const router = useRouter();
  const [form, setForm] = useState<StartupProfile>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof StartupProfile, string>>>({});
  const [loading, setLoading] = useState(false);
  const [depth, setDepth] = useState<Depth>("full");

  const set = <K extends keyof StartupProfile>(k: K, v: StartupProfile[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!form.name.trim()) next.name = "Required.";
    if (form.oneLiner.trim().length < 20) next.oneLiner = "One full sentence — the interview is built from this.";
    if (!form.targetCustomer.trim()) next.targetCustomer = "Be specific. 'Students' is not a customer.";
    if (Object.keys(next).length) { setErrors(next); return; }
    setLoading(true);
    saveSession({ profile: form, depth, transcript: [], checklist: [] });
    router.push("/interview");
  }

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between px-6 py-6">
        <Link href="/"><Logo size={24} /></Link>
        <div className="flex items-center gap-3"><HelpPanel /><ThemeToggle /></div>
      </header>

      <div className="mx-auto max-w-[560px] px-6 pb-24 pt-6">
        <Label>Step 1 of 2</Label>
        <h1 className="mt-4 text-h1 font-medium text-ink-900 dark:text-ink-50">
          Tell me about your startup
        </h1>
        <p className="mt-3 text-base text-ink-600 dark:text-ink-400">
          Three things, then we start. Everything else comes out in the interview.
        </p>

        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-500 dark:text-ink-500">
          <span className="inline-flex items-center gap-1.5"><MessageSquareQuote size={14} /> It will push back</span>
          <span className="inline-flex items-center gap-1.5"><Mic size={14} /> Spoken or typed</span>
        </div>

        <Divider className="my-8" />

        <Label>How deep should it go?</Label>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {([
            { key: "quick" as Depth, title: "Quick overview", time: "5 minutes",
              qs: "6 questions", body: "A short read on the business and the one thing that most decides whether it works." },
            { key: "full" as Depth, title: "Full analysis", time: "15 minutes",
              qs: "12+ questions", body: "Eight areas, scored, with competitors, risks, an investor view and a 90-day plan." },
          ]).map((opt) => {
            const on = depth === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setDepth(opt.key)}
                aria-pressed={on}
                className={cn(
                  "rounded-lg border p-4 text-left transition-colors",
                  on
                    ? "border-ink-900 bg-white dark:border-ink-100 dark:bg-ink-950"
                    : "border-ink-200 hover:border-ink-400 dark:border-ink-800 dark:hover:border-ink-600"
                )}
              >
                <span className="flex items-center justify-between">
                  <span className="text-sm font-medium text-ink-900 dark:text-ink-50">{opt.title}</span>
                  {on && (
                    <span className="grid h-4 w-4 place-items-center rounded-full bg-ink-900 dark:bg-ink-100">
                      <Check size={10} strokeWidth={3} className="text-white dark:text-ink-900" />
                    </span>
                  )}
                </span>
                <span className="mt-1 flex items-center gap-1.5 text-xs text-ink-500">
                  <Clock size={11} /> {opt.time} · {opt.qs}
                </span>
                <span className="mt-2 block text-sm leading-relaxed text-ink-600 dark:text-ink-400">
                  {opt.body}
                </span>
              </button>
            );
          })}
        </div>

        <Divider className="my-8" />

        <form onSubmit={submit} className="space-y-6">
          <Field label="What is it called?" error={errors.name}>
            <Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Aiventra" autoFocus />
          </Field>

          <Field label="What does it do, and for whom?" hint="One sentence. Plain language, no pitch voice." error={errors.oneLiner}>
            <Textarea rows={3} value={form.oneLiner} onChange={(e) => set("oneLiner", e.target.value)}
              placeholder="An AI startup consultant that interviews founders and produces an investor-readiness report." />
          </Field>

          <Field label="Who exactly would use it?" hint="One specific person, not a segment." error={errors.targetCustomer}>
            <Input value={form.targetCustomer} onChange={(e) => set("targetCustomer", e.target.value)}
              placeholder="Pre-seed founders preparing to raise" />
          </Field>

          <div className="grid gap-6 sm:grid-cols-2">
            <Field label="Where are you now?">
              <Select value={form.stage} onChange={(e) => set("stage", e.target.value as Stage)}>
                <option value="idea">Just an idea so far</option>
                <option value="mvp">I have something built</option>
                <option value="revenue">People are paying for it</option>
              </Select>
            </Field>
            <Field label="Industry" optional>
              <Input value={form.industry} onChange={(e) => set("industry", e.target.value)} placeholder="B2B SaaS" />
            </Field>
          </div>

          <Divider />

          <div className="flex items-center justify-between">
            <button type="button" onClick={() => { setForm(DEMO_PROFILE); setErrors({}); }}
              className="text-sm text-ink-500 underline underline-offset-4 hover:text-ink-900 dark:hover:text-ink-200">
              Fill with demo data
            </button>
            <Button type="submit" size="lg" loading={loading} icon={<ArrowRight size={15} />}>
              {depth === "quick" ? "Start quick overview" : "Start full interview"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
