"use client";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";
import { CountUp, Reveal, Stagger, StaggerItem } from "@/components/motion";
import { Button, Divider, Index, Label, Logo, cn } from "@/components/ui";
import { HelpPanel } from "@/components/Term";
import { enter } from "@/lib/motion";

const PRINCIPLES = [
  { n: 1, t: "It asks again when something is missing",
    b: "A general assistant takes your first answer and moves on. This tells you what extra detail would help and asks once more. If you have not looked into something yet, saying so is a perfectly good answer." },
  { n: 2, t: "It cannot invent a number about you",
    b: "Any figure absent from your transcript is stripped server-side before the report exists. Not a tendency. A guarantee." },
  { n: 3, t: "It ends, and it scores you",
    b: "Each area gets a score with the reasoning behind it, and you get a ranked list of what to fix first. You always know when you are finished." },
];

export default function Landing() {
  return (
    <div className="min-h-screen">
      {/* ---------- chrome ---------- */}
      <header className="sticky top-0 z-50 border-b border-ink-200/70 bg-ink-50/70 backdrop-blur-xl dark:border-ink-800/70 dark:bg-ink-950/70">
        <div className="mx-auto flex h-14 max-w-wide items-center justify-between px-6 lg:px-10">
          <Logo size={22} />
          <div className="flex items-center gap-4">
            <HelpPanel />
            <ThemeToggle />
            <Link href="/login" className="hidden text-sm text-ink-500 transition-colors hover:text-ink-950 dark:hover:text-ink-100 sm:block">
              Sign in
            </Link>
            <Link href="/onboarding"><Button size="sm">Start</Button></Link>
          </div>
        </div>
      </header>

      {/* ---------- hero: asymmetric, 12-col, offset ---------- */}
      <section className="graph relative border-b border-ink-200 dark:border-ink-800">
        <div className="mx-auto max-w-wide px-6 py-24 lg:px-10 lg:py-32">
          <div className="grid grid-cols-12 gap-y-14">
            <div className="col-span-12 lg:col-span-7">
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }}>
                <Label>Investor readiness · before the meeting</Label>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}
                transition={{ ...enter, delay: 0.06 }}
                className="mt-7 text-hero font-medium text-ink-950 dark:text-ink-50"
              >
                The questions<br />
                you can&rsquo;t answer.
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                transition={{ ...enter, delay: 0.14 }}
                className="measure mt-8 text-lead text-ink-600 dark:text-ink-400"
              >
                Answer some questions about your idea and get a written report on where it is
                strong, where it is weak, and what to do next. No business background needed —
                anything you might not know is explained as you go.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                transition={{ ...enter, delay: 0.22 }}
                className="mt-10 flex flex-wrap items-center gap-3"
              >
                <Link href="/onboarding">
                  <Button size="lg" icon={<ArrowRight size={14} />}>Start an analysis</Button>
                </Link>
                <Link href="/report/aiventra">
                  <Button size="lg" variant="secondary">Read a sample report</Button>
                </Link>
              </motion.div>
            </div>

            {/* right rail: stats as typography, not cards */}
            <div className="col-span-12 lg:col-span-4 lg:col-start-9">
              <Stagger className="flex flex-row justify-between gap-8 lg:flex-col lg:justify-start lg:gap-10 lg:pt-4">
                {[
                  { v: 8, d: 0, l: "areas examined", s: "" },
                  { v: 15, d: 0, l: "minutes", s: "" },
                  { v: 0, d: 0, l: "numbers invented", s: "" },
                ].map((s) => (
                  <StaggerItem key={s.l}>
                    <p className="num text-numeral font-medium text-ink-950 dark:text-ink-50">
                      <CountUp to={s.v} decimals={s.d} suffix={s.s} />
                    </p>
                    <p className="label mt-1">{s.l}</p>
                  </StaggerItem>
                ))}
              </Stagger>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- the aha moment, shown ---------- */}
      <section className="mx-auto max-w-wide px-6 py-24 lg:px-10 lg:py-32">
        <div className="grid grid-cols-12 gap-x-10 gap-y-12">
          <Reveal className="col-span-12 lg:col-span-4">
            <Label>The difference</Label>
            <h2 className="mt-5 text-h1 text-ink-950 dark:text-ink-50">
              Most AI accepts your first answer.
            </h2>
            <p className="mt-5 text-base text-ink-600 dark:text-ink-400">
              Ask a chatbot to review your startup and it takes whatever you say at face value.
              A good advisor notices when something important is missing and asks about it —
              once more, clearly, without making you feel caught out.
            </p>
            <p className="mt-4 text-base text-ink-600 dark:text-ink-400">
              That is the entire product.
            </p>
          </Reveal>

          {/* transcript: not a card. a document. */}
          <Reveal delay={0.08} className="col-span-12 lg:col-span-7 lg:col-start-6">
            <div className="border-l border-ink-200 pl-6 dark:border-ink-800 sm:pl-10">
              <Stagger className="space-y-7" gap={0.12}>
                <StaggerItem>
                  <p className="label">Interviewer</p>
                  <p className="mt-2 text-lead text-ink-950 dark:text-ink-50">
                    What problem are you solving, and how do you know it is real?
                  </p>
                </StaggerItem>

                <StaggerItem>
                  <p className="label">You</p>
                  <p className="mt-2 text-base text-ink-500">
                    Founders really struggle with pitch prep — there&rsquo;s a lot of interest.
                  </p>
                </StaggerItem>

                <StaggerItem>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="rounded-full bg-amber-50 px-2 py-[3px] font-mono text-mono-sm uppercase text-amber-900 dark:bg-amber-500/10 dark:text-amber-300">
                      A bit more detail would help
                    </span>
                    <span className="text-xs text-ink-500">
                      whether anyone has been spoken to about it
                    </span>
                  </div>
                  <div className="mt-3 border-l-2 border-amber-500 pl-5">
                    <p className="label text-amber-700 dark:text-amber-500">Following up</p>
                    <p className="mt-2 text-lead text-ink-950 dark:text-ink-50">
                      &ldquo;A lot of interest&rdquo; from whom? Name one founder you have
                      actually watched struggle with this.
                    </p>
                  </div>
                </StaggerItem>
              </Stagger>
            </div>
          </Reveal>
        </div>
      </section>

      <Divider />

      {/* ---------- how it works: four steps, scannable in seconds ---------- */}
      <section id="how" className="mx-auto max-w-wide px-6 py-24 lg:px-10">
        <Reveal>
          <div className="grid grid-cols-12 gap-x-10 gap-y-6">
            <div className="col-span-12 lg:col-span-4">
              <Label>How it works</Label>
              <h2 className="mt-5 text-h1 text-ink-950 dark:text-ink-50">
                Four steps, about fifteen minutes.
              </h2>
              <p className="measure mt-5 text-base text-ink-600 dark:text-ink-400">
                Built for first-time founders and students as much as for people who have done
                this before. If a question uses a word you have not met, tap it and the meaning
                appears there and then.
              </p>
            </div>

            <div className="col-span-12 lg:col-span-7 lg:col-start-6">
              <Stagger className="divide-y divide-ink-200 dark:divide-ink-800" gap={0.07}>
                {[
                  { n: 1, t: "Tell us about your idea",
                    b: "Three short fields: what it is, who it is for, and where you are now. No account needed." },
                  { n: 2, t: "Answer some questions",
                    b: "About the problem, the people you are building for, and anything you have found out so far. Type or speak. \u201cI have not looked into that yet\u201d is a fine answer." },
                  { n: 3, t: "We read what you said",
                    b: "Only your own answers are used. Nothing is invented, and no number appears in your report unless you said it." },
                  { n: 4, t: "You get a written report",
                    b: "A score for each area with the reasoning behind it, the main risks, and a ranked list of what to do first." },
                ].map((s) => (
                  <StaggerItem key={s.n}>
                    <div className="flex gap-6 py-6">
                      <Index n={s.n} className="mt-1 shrink-0" />
                      <div>
                        <h3 className="text-h3 text-ink-950 dark:text-ink-50">{s.t}</h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-ink-600 dark:text-ink-400">{s.b}</p>
                      </div>
                    </div>
                  </StaggerItem>
                ))}
              </Stagger>

              <p className="mt-6 text-sm text-ink-500">
                Prefer something quicker? There is a five-minute version with six questions.
              </p>
            </div>
          </div>
        </Reveal>
      </section>

      <Divider />

      {/* ---------- principles: numbered rows, not a card grid ---------- */}
      <section className="mx-auto max-w-wide px-6 py-24 lg:px-10">
        <Reveal><Label>What it does that a chatbot will not</Label></Reveal>
        <Stagger className="mt-12 divide-y divide-ink-200 dark:divide-ink-800" gap={0.08}>
          {PRINCIPLES.map((p) => (
            <StaggerItem key={p.n}>
              <div className="group grid grid-cols-12 gap-x-6 gap-y-3 py-9">
                <div className="col-span-12 flex items-baseline gap-5 lg:col-span-5">
                  <Index n={p.n} className="transition-colors group-hover:text-ink-950 dark:group-hover:text-ink-100" />
                  <h3 className="text-h2 text-ink-950 dark:text-ink-50">{p.t}</h3>
                </div>
                <p className="col-span-12 text-base text-ink-600 dark:text-ink-400 lg:col-span-6 lg:col-start-7">
                  {p.b}
                </p>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </section>

      {/* ---------- close ---------- */}
      <section className="border-t border-ink-200 dark:border-ink-800">
        <div className="mx-auto max-w-wide px-6 py-28 lg:px-10">
          <Reveal>
            <div className="grid grid-cols-12 items-end gap-y-8">
              <div className="col-span-12 lg:col-span-7">
                <h2 className="text-display font-medium text-ink-950 dark:text-ink-50">
                  Find the hole<br />before they do.
                </h2>
              </div>
              <div className="col-span-12 lg:col-span-4 lg:col-start-9">
                <p className="text-base text-ink-600 dark:text-ink-400">
                  Fifteen minutes now is cheaper than a meeting you cannot recover.
                </p>
                <Link href="/onboarding" className="mt-6 inline-block">
                  <Button size="lg" icon={<ArrowRight size={14} />}>Start an analysis</Button>
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <footer className="border-t border-ink-200 dark:border-ink-800">
        <div className={cn("mx-auto flex max-w-wide flex-col gap-5 px-6 py-10 lg:flex-row lg:items-center lg:justify-between lg:px-10")}>
          <Logo size={20} />
          <p className="measure text-xs text-ink-500">
            Reports are generated from your interview answers only. Figures you never stated are
            removed before the report is produced.
          </p>
        </div>
      </footer>
    </div>
  );
}
