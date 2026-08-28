"use client";
import { ArrowRight, Clock, Mic, MessageSquareQuote } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Divider, Eyebrow, Field, Input, Logo, Select, Textarea } from "@/components/ui";
import { ThemeToggle } from "@/components/ThemeToggle";
import { saveSession } from "@/lib/api";
import { DEMO_PROFILE } from "@/lib/mock-data";
import type { StartupProfile, Stage } from "@/lib/types";

const EMPTY: StartupProfile = {
  name: "", oneLiner: "", industry: "", stage: "idea",
  targetCustomer: "", team: "", country: "",
};

export default function Onboarding() {
  const router = useRouter();
  const [form, setForm] = useState<StartupProfile>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof StartupProfile, string>>>({});
  const [loading, setLoading] = useState(false);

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
    saveSession({ profile: form, transcript: [], checklist: [] });
    router.push("/interview");
  }

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between px-6 py-6">
        <Link href="/"><Logo size={24} /></Link>
        <ThemeToggle />
      </header>

      <div className="mx-auto max-w-[560px] px-6 pb-24 pt-6">
        <Eyebrow>Step 1 of 2</Eyebrow>
        <h1 className="mt-4 text-h1 font-medium text-stone-900 dark:text-stone-50">
          Tell me about your startup
        </h1>
        <p className="mt-3 text-base text-stone-600 dark:text-stone-400">
          Three things, then we start. Everything else comes out in the interview.
        </p>

        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-stone-500 dark:text-stone-500">
          <span className="inline-flex items-center gap-1.5"><Clock size={14} /> About 15 minutes</span>
          <span className="inline-flex items-center gap-1.5"><MessageSquareQuote size={14} /> It will push back</span>
          <span className="inline-flex items-center gap-1.5"><Mic size={14} /> Spoken or typed</span>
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
            <Field label="Stage">
              <Select value={form.stage} onChange={(e) => set("stage", e.target.value as Stage)}>
                <option value="idea">Idea</option>
                <option value="mvp">MVP</option>
                <option value="revenue">Revenue</option>
              </Select>
            </Field>
            <Field label="Industry" optional>
              <Input value={form.industry} onChange={(e) => set("industry", e.target.value)} placeholder="B2B SaaS" />
            </Field>
          </div>

          <Divider />

          <div className="flex items-center justify-between">
            <button type="button" onClick={() => { setForm(DEMO_PROFILE); setErrors({}); }}
              className="text-sm text-stone-500 underline underline-offset-4 hover:text-stone-900 dark:hover:text-stone-200">
              Fill with demo data
            </button>
            <Button type="submit" size="lg" loading={loading} icon={<ArrowRight size={15} />}>
              Start interview
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
