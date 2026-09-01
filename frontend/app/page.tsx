"use client";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";
import { CountUp, Reveal, Stagger, StaggerItem } from "@/components/motion";
import { Button, Divider, Index, Label, Logo, cn } from "@/components/ui";
import { enter } from "@/lib/motion";

const PRINCIPLES = [
  { n: 1, t: "It follows up when you dodge",
    b: "A general assistant takes your first answer and moves on. This names what was missing and asks again — twice, if it has to — then records that you conceded." },
  { n: 2, t: "It cannot invent a number about you",
    b: "Any figure absent from your transcript is stripped server-side before the report exists. Not a tendency. A guarantee." },
  { n: 3, t: "It ends, and it scores you",
    b: "Eight areas, each with reasoning and a confidence level, and a ranked list of what to fix first. You know when you are done." },
];

export default function Landing() {
  return (
    <div className="min-h-screen">
      {/* ---------- chrome ---------- */}
      <header className="sticky top-0 z-50 border-b border-ink-200/70 bg-ink-50/70 backdrop-blur-xl dark:border-ink-800/70 dark:bg-ink-950/70">
        <div className="mx-auto flex h-14 max-w-wide items-center justify-between px-6 lg:px-10">
          <Logo size={22} />
          <div className="flex items-center gap-4">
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
                Fifteen minutes of being properly interrogated about your startup.
                You get a scored readiness report that quotes your own words back as evidence,
                and tells you exactly where you would be taken apart.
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
              Ask a chatbot to grill you and it will — politely, once per topic. Real investors
              hear the hedge and stay on it until you produce a number or admit you don&rsquo;t
              have one.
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
                      Too vague
                    </span>
                    <span className="text-xs text-ink-500">
                      no evidence it was observed rather than assumed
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
