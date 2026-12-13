"use client";
import { ArrowRight, Check, Clock, Mic, MessageSquareQuote } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Divider, Label, Field, Input, Logo, Select, Textarea, cn } from "@/components/ui";
import { ThemeToggle } from "@/components/ThemeToggle";
import { HelpPanel } from "@/components/Term";
import { SettingsButton } from "@/components/SettingsPanel";
import { loadSession, saveSession } from "@/lib/api";
import { loadInterviewPreferences } from "@/lib/interview-preferences";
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
  const [rerunStartupId, setRerunStartupId] = useState<string>();
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("rerun") !== "1") return;
    const previous = loadSession();
    if (previous.profile) setForm(previous.profile);
    setDepth(previous.depth ?? "full");
    setRerunStartupId(previous.startupId);
  }, []);

  const set = <K extends keyof StartupProfile>(k: K, v: StartupProfile[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    // Error copy explains what to do next. The old version told people their
    // answer was wrong ("'Students' is not a customer") before they had a chance
    // to understand what was being asked.
    if (!form.name.trim()) next.name = "Please add a name — a working one is fine.";
    if (form.oneLiner.trim().length < 20)
      next.oneLiner = "One full sentence, please — the whole interview is built from this.";
    if (!form.targetCustomer.trim())
      next.targetCustomer = "Please describe who would use it. Even a rough description helps.";
    if (Object.keys(next).length) { setErrors(next); return; }
    setLoading(true);
    try {
      const { archetype, voiceFirst } = loadInterviewPreferences();
      saveSession({ profile: form, depth, archetype, voiceFirst, transcript: [], checklist: [], report: undefined,
        quick: undefined, startupId: rerunStartupId, savedReportId: undefined,
        finishedEarly: false, interviewState: undefined });
      router.push("/interview");
    } catch {
      setLoading(false);
      setErrors({ name: "Could not save the interview in this browser. Free some storage and retry." });
    }
  }

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between px-6 py-6">
        <Link href="/"><Logo size={24} /></Link>
        <div className="flex items-center gap-3"><HelpPanel /><SettingsButton /><ThemeToggle /></div>
      </header>

      <div className="mx-auto max-w-[560px] px-6 pb-24 pt-6">
        <Label>Step 1 of 2</Label>
        <h1 className="mt-4 text-h1 font-medium text-ink-900 dark:text-ink-50">
          Tell me about your startup
        </h1>
        <p className="mt-3 text-base text-ink-600 dark:text-ink-400">
          Three short questions, plus two optional ones. Everything else comes out in the
          interview.
        </p>

        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-500 dark:text-ink-400">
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
                <span className="mt-1 flex items-center gap-1.5 text-xs text-ink-500 dark:text-ink-400">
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
          <Field
            label="What is your startup called?"
            hint="A working name is fine if you have not decided yet."
            error={errors.name}
          >
            <Input value={form.name} onChange={(e) => set("name", e.target.value)}
              placeholder="Type the name here" autoFocus />
          </Field>

          {/* This used to ask "what does it do, and for whom?" — two questions in
              one box, with the second one repeated in the next field. People
              answered the audience here and then could not tell what the next
              field wanted. One question per field now. */}
          <Field
            label="In one sentence, what does it do?"
            hint="Explain it the way you would to a friend who knows nothing about it. No pitch language needed."
            example="It helps final-year students find internships by matching their skills to open roles."
            error={errors.oneLiner}
          >
            <Textarea rows={3} value={form.oneLiner} onChange={(e) => set("oneLiner", e.target.value)}
              placeholder="Write one sentence about what your product does" />
          </Field>

          <Field
            label="Who would use it?"
            hint="Describe the kind of person or company. The narrower you can be, the more useful the report."
            example="Final-year engineering students applying for internships — more useful than just 'students'."
            error={errors.targetCustomer}
          >
            <Input value={form.targetCustomer} onChange={(e) => set("targetCustomer", e.target.value)}
              placeholder="Describe who it is for" />
          </Field>

          <div className="grid gap-6 sm:grid-cols-2">
            {/* "Where are you now?" was read as a location question. */}
            <Field label="How far along are you?">
              <Select value={form.stage} onChange={(e) => set("stage", e.target.value as Stage)}>
                <option value="idea">Just an idea so far</option>
                <option value="mvp">I have something built</option>
                <option value="revenue">People are paying for it</option>
              </Select>
            </Field>
            {/* "B2B SaaS" as a placeholder taught the wrong answer shape — it is a
                business model, not an industry, and it is jargon. */}
            <Field
              label="What area is it in?"
              hint="For example: education, healthcare, farming, finance, delivery."
              optional
            >
              <Input value={form.industry} onChange={(e) => set("industry", e.target.value)}
                placeholder="Leave blank if unsure" />
            </Field>
          </div>

          <Divider />

          <div className="flex items-center justify-between">
            <button type="button" onClick={() => { setForm(DEMO_PROFILE); setErrors({}); }}
              className="text-sm text-ink-500 dark:text-ink-400 underline underline-offset-4 hover:text-ink-900 dark:hover:text-ink-200">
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
