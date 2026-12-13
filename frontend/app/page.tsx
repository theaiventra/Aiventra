"use client";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight, ArrowUp, ArrowUpRight, Check, Mic, Minus, Plus,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Announcement, SiteNav } from "@/components/SiteNav";
import { Reveal, Stagger, StaggerItem } from "@/components/motion";
import { Button, Index, Label, Logo, TONE, cn, toneForScore } from "@/components/ui";
import { enter, quick } from "@/lib/motion";

/*
 * Landing page.
 *
 * Built from the references: the floating pill nav and product-in-the-hero of
 * CoolDock and Supaste, Cuberto's editorial statement and stacked numbered
 * cards, Outcrowd's dark sections and huge numerals, Rekorder's italic serif
 * accents and FAQ, IEEE RAS's mono HUD labels — held together by the restraint
 * of Linear, Vercel, Stripe and Apple.
 *
 * Every claim on this page is something the product actually does. Anything
 * shown as a score or a to-do is labelled as a sample.
 */

/* The interview's real probe areas, in plain English. */
const AREAS = [
  "Problem evidence", "Customer", "Why now", "Free alternatives", "Product",
  "Market size", "Go-to-market", "Pricing", "Team", "Execution",
  "Traction", "Business model", "Moat", "Long-term vision", "Founder fit",
  "Company basics", "Money and support", "Plan and risks",
];

/* ============================ hero visual ============================ */

/* The window now sits below the hero, so its lines play when it scrolls into view. */
function at(i: number) {
  return {
    initial: { opacity: 0, y: 10 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: "-10% 0px" } as const,
    transition: { ...enter, delay: 0.45 + i * 0.32 },
  };
}

/* ============================ hero pieces ============================ */

/** What the pill in the headline types, step by step. The ring fills a quarter per step. */
const PILL_STEPS = [
  { label: "AI interview", text: "What’s your CAC?" },
  { label: "Verifying", text: "Revenue via Razorpay" },
  { label: "Scoring", text: "Tier 1 · FinTech" },
  { label: "Verified", text: "Visible to investors ✓" },
] as const;

/** Circumference of the pill's ring (r = 23 in a 56 box). */
const RING = 2 * Math.PI * 23;

/**
 * Types a step, holds it, erases it, moves on. The server renders step one with
 * nothing typed, so the first paint matches. With reduced motion there is no
 * typing: each step appears whole and the next replaces it.
 */
function usePillSteps() {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const [chars, setChars] = useState(0);
  const [erasing, setErasing] = useState(false);
  const letters = Array.from(PILL_STEPS[step].text);

  useEffect(() => {
    const full = Array.from(PILL_STEPS[step].text).length;
    const next = () => { setStep((s) => (s + 1) % PILL_STEPS.length); setErasing(false); };
    let t: ReturnType<typeof setTimeout>;
    if (reduce) {
      setChars(full);
      t = setTimeout(next, 2800);
    } else if (!erasing) {
      t = chars < full
        ? setTimeout(() => setChars((c) => c + 1), chars === 0 ? 450 : 45 + Math.random() * 40)
        : setTimeout(() => setErasing(true), step === PILL_STEPS.length - 1 ? 2600 : 1600);
    } else {
      t = chars > 0
        ? setTimeout(() => setChars((c) => c - 1), 20)
        : setTimeout(next, 220);
    }
    return () => clearTimeout(t);
  }, [reduce, step, chars, erasing]);

  // The ring fills while a step types, and stays full for that step while it erases.
  // Worked out from state only (not from reduce), so the server and first client render agree.
  const done = erasing ? 1 : chars / letters.length;
  return {
    step,
    typed: letters.slice(0, chars).join(""),
    progress: (step + done) / PILL_STEPS.length,
  };
}

/** A sliver of the product set inside the headline, after "Get grilled". Sized in em so it scales with the type. */
function HeroPill() {
  const { step, typed, progress } = usePillSteps();
  const s = PILL_STEPS[step];
  return (
    <span title="Interview, verify, score, get seen"
      className="hidden h-[0.75em] items-center gap-[0.11em] rounded-full bg-ink-950 pl-[0.12em] pr-[0.2em] align-middle text-white lg:inline-flex dark:bg-ink-800">
      <svg viewBox="0 0 56 56" className="h-[0.5em] w-[0.5em] shrink-0" aria-hidden="true">
        <circle cx="28" cy="28" r="23" fill="none" stroke="#2A2623" strokeWidth="6" />
        <circle cx="28" cy="28" r="23" fill="none" stroke="#4A63FF" strokeWidth="6"
          strokeDasharray={RING} strokeLinecap="round" transform="rotate(-90 28 28)"
          style={{
            strokeDashoffset: RING * (1 - progress),
            opacity: progress > 0 ? 1 : 0,
            transition: "stroke-dashoffset 320ms cubic-bezier(.16,1,.3,1)",
          }} />
        <text x="28" y="34.5" textAnchor="middle" fill="#fff" fontSize="18" fontWeight="700"
          fontFamily="Inter Variable, Inter, sans-serif">{step + 1}</text>
      </svg>
      <span className="grid text-[0.143em] font-medium leading-[1.3] tracking-normal">
        {/* Invisible copies of every step hold the pill at its widest, so the headline never shifts. */}
        {PILL_STEPS.map((p) => (
          <span key={p.label} className="invisible col-start-1 row-start-1 flex flex-col">
            <span className="font-mono text-[0.64em] uppercase tracking-[0.1em]">{p.label}</span>
            <span className="whitespace-nowrap">{p.text}<span className="ml-0.5 inline-block w-px" /></span>
          </span>
        ))}
        <span className="col-start-1 row-start-1 flex flex-col">
          <span className="font-mono text-[0.64em] uppercase tracking-[0.1em] text-accent-300">{s.label}</span>
          <span className="whitespace-nowrap">
            {typed}<span className="ml-0.5 inline-block h-[1em] w-px translate-y-[0.15em] animate-caret bg-accent-300" />
          </span>
        </span>
      </span>
    </span>
  );
}

/** The investor area: apply for access, then browse published founders. */
const INVESTOR_HREF = "/investors";

function ActionRow({ href, title, sub, primary, dashed, external }: {
  href: string; title: string; sub: React.ReactNode; primary?: boolean; dashed?: boolean; external?: boolean;
}) {
  return (
    <Link href={href}
      className={cn(
        "group flex items-center justify-between gap-4 rounded-[22px] px-6 text-[17px] font-medium tracking-[-0.02em] transition-colors sm:text-[19px]",
        primary
          ? "bg-ink-950 py-6 text-white hover:bg-ink-800 dark:bg-ink-50 dark:text-ink-950 dark:hover:bg-white"
          : dashed
            ? "border border-dashed border-ink-300 py-5 text-ink-950 hover:border-ink-500 hover:bg-white/60 dark:border-ink-700 dark:text-ink-50 dark:hover:bg-ink-900"
            : "border border-ink-200 bg-white py-5 text-ink-950 hover:border-ink-400 dark:border-ink-800 dark:bg-ink-900/60 dark:text-ink-50 dark:hover:border-ink-600"
      )}>
      <span>
        {title}
        <span className={cn("mt-0.5 block text-[13px] font-normal tracking-normal",
          primary ? "text-ink-400 dark:text-ink-500" : "text-ink-500")}>
          {sub}
        </span>
      </span>
      {primary ? (
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent text-white transition-transform duration-300 group-hover:translate-x-1">
          <ArrowRight size={18} />
        </span>
      ) : external ? (
        <ArrowUpRight size={20} className="shrink-0 text-ink-400 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink-950 dark:group-hover:text-white" />
      ) : (
        <ArrowRight size={20} className="shrink-0 text-ink-400 transition-transform duration-300 group-hover:translate-x-1 group-hover:text-ink-950 dark:group-hover:text-white" />
      )}
    </Link>
  );
}

function ProductWindow() {
  return (
    <div className="relative mx-auto mt-16 max-w-5xl sm:mt-20">
      {/* A soft pool of the accent under the window. Light, not a gradient mesh. */}
      <div aria-hidden="true"
        className="pointer-events-none absolute -inset-x-16 -top-16 bottom-10 bg-[radial-gradient(55%_55%_at_50%_10%,rgba(46,75,255,0.16),transparent_70%)]" />

      <motion.div
        initial={{ opacity: 0, y: 48, scale: 0.97 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, margin: "-10% 0px" }}
        transition={{ ...enter, duration: 1 }}
        className="relative overflow-hidden rounded-3xl border border-ink-800 bg-ink-950 text-ink-100 shadow-deep"
      >
        {/* window chrome */}
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
          <div className="flex gap-1.5" aria-hidden="true">
            {[0, 1, 2].map((i) => <span key={i} className="h-2.5 w-2.5 rounded-full bg-white/15" />)}
          </div>
          <p className="font-mono text-mono-xs uppercase text-ink-500">Interview · Problem evidence</p>
          <p className="num font-mono text-mono-xs uppercase text-ink-500">03 / 15</p>
        </div>

        <div className="grid md:grid-cols-[230px_1fr]">
          <aside className="hidden border-r border-white/[0.07] p-6 md:block">
            <p className="font-mono text-mono-xs uppercase text-ink-600">Areas</p>
            <ul className="mt-5 space-y-3">
              {AREAS.slice(0, 8).map((a, i) => (
                <li key={a} className="flex items-center gap-3 text-[13px]">
                  <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full",
                    i < 2 ? "bg-emerald-400" : i === 2 ? "bg-accent-400" : "bg-white/15")} />
                  <span className={cn(i === 2 ? "text-white" : i < 2 ? "text-ink-400" : "text-ink-600")}>{a}</span>
                </li>
              ))}
              <li className="pl-[18px] text-[13px] text-ink-700">+ 7 more</li>
            </ul>
          </aside>

          <div className="graph-dark p-6 text-left sm:p-10">
            <motion.div {...at(0)}>
              <p className="font-mono text-mono-xs uppercase text-ink-500">Aiventra</p>
              <p className="mt-2 text-[17px] leading-snug tracking-[-0.01em] text-white sm:text-xl">
                What problem are you solving, and how do you know it is real?
              </p>
            </motion.div>

            <motion.div {...at(1)} className="mt-7">
              <p className="font-mono text-mono-xs uppercase text-ink-500">You</p>
              <p className="mt-2 text-[15px] text-ink-400">
                Students really struggle with pitch prep. There&rsquo;s a lot of interest.
              </p>
            </motion.div>

            <motion.div {...at(2)}
              className="mt-7 rounded-2xl border border-accent-500/40 bg-accent-500/[0.09] p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-full bg-accent-500 px-2.5 py-[3px] font-mono text-mono-xs uppercase text-white">
                  Asking again
                </span>
                <span className="text-xs text-ink-400">It didn&rsquo;t say who, or how you know.</span>
              </div>
              <p className="mt-3 text-[17px] leading-snug tracking-[-0.01em] text-white sm:text-xl">
                &ldquo;A lot of interest&rdquo; from whom? Name one student you have watched struggle
                with this.
              </p>
            </motion.div>

            <motion.div {...at(3)} className="mt-5 flex flex-wrap gap-2">
              {["I can name someone", "I’ve assumed it so far", "What does this mean?"].map((o) => (
                <span key={o}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-[13px] text-ink-200">
                  {o}
                </span>
              ))}
            </motion.div>

            <motion.div {...at(4)}
              className="mt-6 flex items-center gap-3 rounded-full border border-white/10 bg-white/[0.03] py-2 pl-5 pr-2">
              <span className="flex-1 text-sm text-ink-500">
                Or type your answer<span className="ml-0.5 inline-block h-4 w-px translate-y-[3px] animate-caret bg-ink-400" />
              </span>
              <Mic size={16} className="text-ink-500" aria-hidden="true" />
              <span className="grid h-8 w-8 place-items-center rounded-full bg-accent-500 text-white" aria-hidden="true">
                <ArrowUp size={15} />
              </span>
            </motion.div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

/* ============================ how it works: stacked cards ============================ */

type Step = { n: number; t: string; b: string; visual: React.ReactNode };

const STEPS: Step[] = [
  {
    n: 1, t: "Tell it about your idea",
    b: "Three short fields: what it is, who it is for, and where you are now. No account and no business background needed.",
    visual: (
      <div className="space-y-2.5">
        {[["What it is", "A tool that helps students prepare a pitch"], ["Who it is for", "First-year founders at my college"], ["Where you are", "Idea, talked to a few people"]].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3">
            <p className="font-mono text-mono-xs uppercase text-ink-500">{k}</p>
            <p className="mt-1 text-sm text-ink-200">{v}</p>
          </div>
        ))}
      </div>
    ),
  },
  {
    n: 2, t: "Get interviewed, properly",
    b: "Tap an answer or type one. When something important is missing it asks again, and you can ask what any question means before you answer. Stop whenever you have covered enough.",
    visual: (
      <div className="space-y-3">
        <p className="text-[15px] leading-snug text-ink-900 dark:text-ink-100">Who has already tried to solve this, and what did they use?</p>
        <div className="flex flex-wrap gap-2">
          {["A free tool", "Asked a senior", "Nothing yet", "Not sure"].map((o, i) => (
            <span key={o} className={cn("rounded-full border px-3.5 py-1.5 text-[13px]",
              i === 0 ? "border-ink-950 bg-ink-950 text-white dark:border-ink-50 dark:bg-ink-50 dark:text-ink-950"
                : "border-ink-300 text-ink-700 dark:border-ink-700 dark:text-ink-300")}>{o}</span>
          ))}
        </div>
        <p className="text-xs text-ink-500"><span className="underline decoration-dotted underline-offset-4">What does this mean?</span></p>
      </div>
    ),
  },
  {
    n: 3, t: "It does the research",
    b: "Competitors, market size and recent news in your sector, pulled from the live web. Every claim links to the page it came from, so you can check it yourself.",
    visual: (
      <div className="divide-y divide-white/10 rounded-xl border border-white/10">
        {["Direct competitor", "Free alternative", "Recent funding in your sector"].map((r) => (
          <div key={r} className="flex items-center justify-between px-4 py-3 text-sm">
            <span className="text-ink-200">{r}</span>
            <span className="inline-flex items-center gap-1 font-mono text-mono-xs uppercase text-accent-300">Source <ArrowUpRight size={11} /></span>
          </div>
        ))}
      </div>
    ),
  },
  {
    n: 4, t: "Get a report you can act on",
    b: "Thirteen categories, each scored with the reasoning behind it and exactly what would move it up a level. Then a short list of what to do this week.",
    visual: (
      <div className="space-y-3.5">
        {([["Problem", 6.5], ["Customer", 7.5], ["Competition", 4.5]] as const).map(([k, v]) => (
          <div key={k}>
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-ink-700 dark:text-ink-300">{k}</span>
              <span className={cn("num font-medium", TONE[toneForScore(v)].text)}>{v.toFixed(1)}</span>
            </div>
            <div className="mt-1.5 h-1 rounded-full bg-ink-200 dark:bg-ink-800">
              <div className={cn("h-full rounded-full", TONE[toneForScore(v)].bar)} style={{ width: `${v * 10}%` }} />
            </div>
          </div>
        ))}
        <p className="label pt-1">Sample scores</p>
      </div>
    ),
  },
  {
    n: 5, t: "Come back, and it remembers",
    b: "Sign in and your next interview starts from what you said last time. It checks what you committed to, and shows whether your scores are moving.",
    visual: (
      <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
        <p className="font-mono text-mono-xs uppercase text-ink-500">Last time you said</p>
        <p className="mt-2 text-sm text-ink-200">&ldquo;I&rsquo;ll talk to ten students before building more.&rdquo;</p>
        <p className="mt-3 text-sm text-white">How many of those conversations happened?</p>
      </div>
    ),
  },
];

function StackedSteps() {
  return (
    <div className="relative mt-14">
      {STEPS.map((s, i) => {
        const dark = i % 2 === 0;
        return (
          <div key={s.n} className="sticky" style={{ top: 92 + i * 16 }}>
            <div className={cn(
              "mb-6 grid min-h-[340px] gap-10 overflow-hidden rounded-3xl p-8 sm:p-12 lg:grid-cols-12",
              dark ? "border border-ink-800 bg-ink-950 text-ink-50 dark:bg-ink-900" : "surface"
            )}>
              <div className="flex flex-col lg:col-span-7">
                <div className="flex items-center justify-between">
                  <span className={cn("num font-mono text-mono-sm", dark ? "text-ink-500" : "text-ink-400")}>
                    {String(s.n).padStart(2, "0")}
                  </span>
                </div>
                <h3 className={cn("mt-auto pt-10 text-[clamp(1.9rem,3.4vw,3rem)] font-semibold leading-[1] tracking-[-0.045em]",
                  dark ? "text-white" : "text-ink-950 dark:text-ink-50")}>
                  {s.t}
                </h3>
                <p className={cn("mt-4 max-w-md text-base", dark ? "text-ink-400" : "text-ink-600 dark:text-ink-400")}>
                  {s.b}
                </p>
              </div>
              <div className="self-end lg:col-span-5">{s.visual}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ============================ bento ============================ */

function Tile({ className, title, body, children }: {
  className?: string; title: string; body: string; children: React.ReactNode;
}) {
  return (
    <StaggerItem className={cn("surface flex flex-col overflow-hidden p-7", className)}>
      <div className="flex-1">{children}</div>
      <h3 className="mt-7 text-lg font-semibold tracking-[-0.025em] text-ink-950 dark:text-ink-50">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-600 dark:text-ink-400">{body}</p>
    </StaggerItem>
  );
}

function Bento() {
  const scores = [["Problem", 6.5], ["Customer", 7.5], ["Market", 5.5], ["Competition", 4.5], ["Pricing", 5.0], ["Team", 8.0]] as const;
  return (
    <Stagger className="mt-14 grid gap-4 lg:grid-cols-6" gap={0.06}>
      <Tile className="lg:col-span-4 lg:row-span-2"
        title="Every score explains itself"
        body="Each category has a score, the evidence behind it from your own answers, and what it would take to reach the next level.">
        <div className="flex items-center justify-between">
          <Label>Sample report</Label>
          <span className="num text-numeral font-semibold text-amber-600 dark:text-amber-400">6.1</span>
        </div>
        <div className="mt-6 grid gap-x-10 gap-y-4 sm:grid-cols-2">
          {scores.map(([k, v]) => (
            <div key={k}>
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-ink-700 dark:text-ink-300">{k}</span>
                <span className={cn("num font-medium", TONE[toneForScore(v)].text)}>{v.toFixed(1)}</span>
              </div>
              <div className="mt-1.5 h-1 rounded-full bg-ink-200 dark:bg-ink-800">
                <div className={cn("h-full rounded-full", TONE[toneForScore(v)].bar)} style={{ width: `${v * 10}%` }} />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-7 rounded-xl border border-ink-200 bg-paper/60 p-4 dark:border-ink-800 dark:bg-ink-950/40">
          <p className="label">Competition · to reach 5</p>
          <p className="mt-1.5 text-sm text-ink-800 dark:text-ink-200">
            Name the free tool your users rely on today, and the one thing it cannot do for them.
          </p>
        </div>
      </Tile>

      <Tile className="lg:col-span-2"
        title="Competitors, with sources"
        body="Found on the live web, never from memory. Each one links to where it was found.">
        <div className="divide-y divide-ink-200 rounded-xl border border-ink-200 dark:divide-ink-800 dark:border-ink-800">
          {["Direct", "Free alternative", "Adjacent"].map((r) => (
            <div key={r} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
              <span className="text-ink-700 dark:text-ink-300">{r}</span>
              <ArrowUpRight size={14} className="text-accent-600 dark:text-accent-400" />
            </div>
          ))}
        </div>
      </Tile>

      <Tile className="lg:col-span-2"
        title="Ask what anything means"
        body="Startup words are explained right where they appear, so nobody has to pretend.">
        <p className="text-[15px] leading-relaxed text-ink-800 dark:text-ink-200">
          How big is your{" "}
          <span className="underline decoration-accent-500 decoration-dotted decoration-2 underline-offset-4">market</span>?
        </p>
        <div className="mt-3 rounded-xl bg-ink-950 p-3.5 text-[13px] leading-relaxed text-ink-200 dark:bg-ink-800">
          How many people could ever buy this, and how much they would spend.
        </div>
      </Tile>

      <Tile className="lg:col-span-2"
        title="Practise the pitch out loud"
        body="A spoken mock investor asks the hard questions, then shows you what landed and what did not.">
        <div className="grid h-full min-h-[120px] place-items-center">
          <span className="relative grid h-20 w-20 place-items-center rounded-full bg-accent text-white shadow-glow">
            <span aria-hidden="true" className="absolute -inset-3 rounded-full border border-accent-500/30" />
            <span aria-hidden="true" className="absolute -inset-6 rounded-full border border-accent-500/15" />
            <Mic size={26} />
          </span>
        </div>
      </Tile>

      <Tile className="lg:col-span-2"
        title="This week, not someday"
        body="The report ends with a short list of what to do next, ranked by what moves your score most.">
        <ul className="space-y-2.5">
          {["Talk to ten students who pitched this term", "Note what each one used instead", "Only then build the next feature"].map((t, i) => (
            <li key={t} className="flex items-start gap-2.5 text-sm text-ink-700 dark:text-ink-300">
              <span className={cn("mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border",
                i === 0 ? "border-ink-950 bg-ink-950 text-white dark:border-ink-50 dark:bg-ink-50 dark:text-ink-950" : "border-ink-300 dark:border-ink-700")}>
                {i === 0 && <Check size={10} strokeWidth={3} />}
              </span>
              {t}
            </li>
          ))}
        </ul>
      </Tile>

      <Tile className="lg:col-span-2"
        title="Progress you can see"
        body="Signed in, every run is compared with the last, so you know whether the work is paying off.">
        <svg viewBox="0 0 200 80" className="h-24 w-full" role="img" aria-label="Sample score rising over three sessions">
          <path d="M8 64 L100 44 L192 18" fill="none" stroke="currentColor" strokeWidth="2"
            className="text-accent-600 dark:text-accent-400" />
          {[[8, 64, "4.8"], [100, 44, "5.6"], [192, 18, "6.4"]].map(([x, y, l]) => (
            <g key={String(l)}>
              <circle cx={Number(x)} cy={Number(y)} r="4" className="fill-white stroke-accent-600 dark:fill-ink-900 dark:stroke-accent-400" strokeWidth="2" />
              <text x={Number(x)} y={Number(y) - 10} textAnchor={x === 8 ? "start" : x === 192 ? "end" : "middle"}
                className="fill-ink-500 font-mono text-[10px]">{String(l)}</text>
            </g>
          ))}
        </svg>
        <p className="label">Sample · three sessions</p>
      </Tile>
    </Stagger>
  );
}

/* ============================ FAQ ============================ */

const FAQ = [
  { q: "Do I need an account?",
    a: "No. You can run a full analysis without one. Sign in if you want Aiventra to remember your startup, so the next interview picks up from where the last one ended." },
  { q: "How is this different from asking ChatGPT?",
    a: "A chatbot takes your first answer and moves on. Aiventra checks each answer, asks again when something important is missing, researches the market with sources, and ends with a scored report. It is an interview with a finish line, not an open chat." },
  { q: "Can it make up numbers about my startup?",
    a: "No. Any figure about your startup that you never said is removed before the report is produced. Market figures come from the web, and each one links to the page it came from." },
  { q: "I’m not a business person. Will I understand the questions?",
    a: "Yes. Questions are in plain English, most come with answers you can simply tap, and you can ask what any question means before you answer it." },
  { q: "How long does it take?",
    a: "The quick version is six questions and about five minutes. The full interview goes much deeper and takes longer, and you can stop and get your report once you have covered enough." },
  { q: "What happens to my answers?",
    a: "If you are not signed in, your reports stay in this browser. If you are signed in, short summaries of what you said, your scores and your open to-dos are saved to your account, and only you can read them." },
];

function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="divide-y divide-ink-200 border-y border-ink-200 dark:divide-ink-800 dark:border-ink-800">
      {FAQ.map((f, i) => {
        const on = open === i;
        return (
          <div key={f.q}>
            <button onClick={() => setOpen(on ? null : i)} aria-expanded={on}
              className="flex w-full items-center justify-between gap-6 py-6 text-left">
              <span className="text-lg font-medium tracking-[-0.02em] text-ink-950 dark:text-ink-50">{f.q}</span>
              <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full border transition-colors",
                on ? "border-ink-950 bg-ink-950 text-white dark:border-ink-50 dark:bg-ink-50 dark:text-ink-950"
                  : "border-ink-300 text-ink-600 dark:border-ink-700 dark:text-ink-400")}>
                {on ? <Minus size={14} /> : <Plus size={14} />}
              </span>
            </button>
            <AnimatePresence initial={false}>
              {on && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }} transition={quick} className="overflow-hidden">
                  <p className="measure pb-7 pr-14 text-base text-ink-600 dark:text-ink-400">{f.a}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

/* ============================ page ============================ */

export default function Landing() {
  return (
    <div className="min-h-screen overflow-x-clip">
      <Announcement />
      <SiteNav wide />

      {/* ---------- hero: headline on the left, every action on the right ---------- */}
      <section>
        <div className="mx-auto max-w-wide px-6 pt-14 sm:pt-20 lg:px-10">
          <div className="grid items-end gap-12 lg:grid-cols-[1.55fr_1fr] lg:gap-14">
            <div className="min-w-0">
              <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }}
                className="label">
                AI-powered founder intelligence platform
              </motion.p>

              {/*
                Three lines from sm up, four on a phone ("by AI." and "Get found" split).
                The size is capped so the widest line, "Get grilled" plus the pill, always
                fits the left column: from lg the column is a fixed share of the page, and
                from 1280px it stops growing (max-w-wide), so the cap holds to any width.
                Each line fades up on its own, in turn (globals.css, .hero-line).
              */}
              <h1
                aria-label="Get grilled by AI. Get found by investors."
                className="mt-6 text-[clamp(2.75rem,14vw,4.5rem)] font-bold leading-[0.94] tracking-[-0.065em] text-ink-950 sm:text-[clamp(4.5rem,9vw,5.75rem)] lg:text-[clamp(4.5rem,7.3vw,6rem)] dark:text-ink-50"
              >
                <span aria-hidden="true" className="hero-line block" style={{ animationDelay: "60ms" }}>
                  Get grilled <HeroPill />
                </span>
                <span aria-hidden="true" className="hero-line block" style={{ animationDelay: "150ms" }}>
                  by AI. <span className="block sm:inline">Get found</span>
                </span>
                <span aria-hidden="true" className="hero-line block" style={{ animationDelay: "240ms" }}>
                  <span className="serif-accent block text-[1.05em] text-accent-600 dark:text-accent-400">
                    by investors.
                  </span>
                </span>
              </h1>

              <motion.p
                initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                transition={{ ...enter, delay: 0.32 }}
                className="mt-7 max-w-[34rem] text-lead text-ink-600 dark:text-ink-400"
              >
                Take an AI mock interview, verify your revenue, and get ranked. Investors see
                verified founders by tier and sector, so they don&rsquo;t have to dig through
                their inbox.
              </motion.p>
            </div>

            {/* right: every action, stacked */}
            <motion.div
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
              transition={{ ...enter, delay: 0.2 }}
              className="flex flex-col gap-2.5 lg:pb-1"
            >
              <ActionRow href="/onboarding" title="I’m a founder"
                sub={<>Start your AI interview · <span className="whitespace-nowrap">No account needed</span></>} primary />
              <ActionRow href={INVESTOR_HREF} title="I’m an investor" sub="Browse verified founders by tier & sector" />
              <ActionRow href="/report/aiventra" title="Read a sample report" sub="See what investors see" external />
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.35 }}
            className="mt-14 grid grid-cols-2 gap-y-3 border-t border-ink-300/70 pt-5 font-mono text-mono-xs uppercase text-ink-500 sm:flex sm:justify-between dark:border-ink-800"
          >
            <span>18 areas examined</span>
            <span>Revenue verified</span>
            <span>3 tiers</span>
            <span>Every source linked</span>
          </motion.div>
        </div>
      </section>

      {/* ---------- the product, in action ---------- */}
      <section className="mx-auto max-w-wide px-6 lg:px-10">
        <ProductWindow />
      </section>

      {/* ---------- the eighteen areas, as a slow ribbon ---------- */}
      <section className="py-14">
        <p className="label text-center">Eighteen areas, read the way an investor reads a startup</p>
        <div className="fade-x mt-6 overflow-hidden">
          <div className="flex w-max animate-marquee gap-2.5 hover:[animation-play-state:paused]">
            {[...AREAS, ...AREAS].map((a, i) => (
              <span key={`${a}-${i}`} aria-hidden={i >= AREAS.length}
                className="whitespace-nowrap rounded-full border border-ink-200/80 bg-white/70 px-4 py-2 text-sm text-ink-700 dark:border-ink-800 dark:bg-ink-900/60 dark:text-ink-300">
                {a}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- editorial statement ---------- */}
      <section className="mx-auto max-w-wide px-6 py-20 lg:px-10 lg:py-28">
        <div className="grid grid-cols-12 gap-y-6">
          <Reveal className="col-span-12 lg:col-span-3">
            <Label>What it is</Label>
          </Reveal>
          <Reveal delay={0.06} className="col-span-12 lg:col-span-9">
            <p className="text-[clamp(1.65rem,3.3vw,2.9rem)] font-medium leading-[1.12] tracking-[-0.035em] text-ink-400 dark:text-ink-600">
              Most AI accepts your first answer.{" "}
              <span className="text-ink-950 dark:text-ink-50">
                Aiventra is built to <span className="serif-accent">notice what&rsquo;s missing</span>,
                ask once more, and only then write anything down
              </span>{" "}
              so your report is about your startup, not a{" "}
              <span className="serif-accent text-ink-950 dark:text-ink-50">flattering guess.</span>
            </p>
          </Reveal>
        </div>
      </section>

      {/* ---------- the difference, on dark ---------- */}
      <section className="px-3 sm:px-6">
        <div className="graph-dark mx-auto max-w-wide overflow-hidden rounded-3xl border border-ink-800 bg-ink-950 px-6 py-20 text-ink-50 dark:bg-ink-900 sm:px-12 lg:py-28">
          <Reveal>
            <p className="font-mono text-mono-xs uppercase text-ink-500">The difference</p>
            <h2 className="mt-5 max-w-3xl text-display text-white">
              Same answer. <span className="serif-accent">Different</span> follow-up.
            </h2>
          </Reveal>

          <div className="mt-14 grid gap-4 lg:grid-cols-2">
            <Reveal className="rounded-2xl border border-white/10 bg-white/[0.03] p-7 sm:p-9">
              <p className="font-mono text-mono-xs uppercase text-ink-500">A typical chatbot</p>
              <p className="mt-6 text-sm text-ink-500">You</p>
              <p className="mt-1 text-[15px] text-ink-300">There&rsquo;s a lot of interest from students.</p>
              <p className="mt-6 text-sm text-ink-500">Reply</p>
              <p className="mt-1 text-[15px] text-ink-300">
                That&rsquo;s great, strong interest is a good sign! Next, let&rsquo;s talk about your
                go-to-market strategy.
              </p>
              <p className="mt-8 border-t border-white/10 pt-5 text-sm text-ink-500">
                Moves on. The weakest claim in your pitch is now in your report.
              </p>
            </Reveal>

            <Reveal delay={0.08} className="rounded-2xl border border-accent-500/40 bg-accent-500/[0.08] p-7 sm:p-9">
              <p className="font-mono text-mono-xs uppercase text-accent-300">Aiventra</p>
              <p className="mt-6 text-sm text-ink-500">You</p>
              <p className="mt-1 text-[15px] text-ink-300">There&rsquo;s a lot of interest from students.</p>
              <p className="mt-6 text-sm text-ink-500">Follow-up</p>
              <p className="mt-1 text-[15px] text-white">
                &ldquo;A lot of interest&rdquo; from whom? Name one student you have watched struggle
                with this, and what they did about it.
              </p>
              <p className="mt-8 border-t border-accent-500/25 pt-5 text-sm text-ink-300">
                Asks once more. If you haven&rsquo;t checked yet, saying so is a perfectly good answer.
              </p>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ---------- how it works ---------- */}
      <section id="how" className="mx-auto max-w-wide scroll-mt-28 px-6 py-24 lg:px-10 lg:py-32">
        <Reveal className="grid grid-cols-12 items-end gap-y-6">
          <div className="col-span-12 lg:col-span-7">
            <Label>How it works</Label>
            <h2 className="mt-5 text-display text-ink-950 dark:text-ink-50">
              From idea to <span className="serif-accent whitespace-nowrap">next step.</span>
            </h2>
          </div>
          <p className="col-span-12 text-base text-ink-600 dark:text-ink-400 lg:col-span-4 lg:col-start-9">
            Built for first-time founders and students as much as for people who have done this
            before.
          </p>
        </Reveal>
        <StackedSteps />
      </section>

      {/* ---------- inside the report ---------- */}
      <section className="mx-auto max-w-wide px-6 pb-24 lg:px-10 lg:pb-32">
        <Reveal className="grid grid-cols-12 items-end gap-y-6">
          <div className="col-span-12 lg:col-span-7">
            <Label>Inside the report</Label>
            <h2 className="mt-5 text-display text-ink-950 dark:text-ink-50">
              Not a wall of text. <span className="serif-accent whitespace-nowrap">A plan.</span>
            </h2>
          </div>
          <div className="col-span-12 lg:col-span-4 lg:col-start-9">
            <Link href="/report/aiventra"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-950 underline decoration-ink-300 underline-offset-4 hover:decoration-ink-950 dark:text-ink-50 dark:decoration-ink-700">
              Open the full sample report <ArrowUpRight size={14} />
            </Link>
          </div>
        </Reveal>
        <Bento />
      </section>

      {/* ---------- FAQ ---------- */}
      <section id="faq" className="mx-auto max-w-wide scroll-mt-28 border-t border-ink-200 px-6 py-24 lg:px-10 lg:py-32 dark:border-ink-800">
        <div className="grid grid-cols-12 gap-y-10">
          <Reveal className="col-span-12 lg:col-span-4">
            <Label>FAQ</Label>
            <h2 className="mt-5 text-h1 text-ink-950 dark:text-ink-50">
              Questions, <span className="serif-accent">answered.</span>
            </h2>
          </Reveal>
          <Reveal delay={0.06} className="col-span-12 lg:col-span-8">
            <Faq />
          </Reveal>
        </div>
      </section>

      {/* ---------- close ---------- */}
      <section className="px-3 pb-6 sm:px-6">
        <div className="graph-dark relative mx-auto max-w-wide overflow-hidden rounded-3xl border border-ink-800 bg-ink-950 px-6 py-24 text-center dark:bg-ink-900 sm:py-32">
          <div aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_60%_at_50%_100%,rgba(46,75,255,0.28),transparent_70%)]" />
          <Reveal className="relative">
            <h2 className="mx-auto max-w-4xl text-display text-white">
              Your next pitch,<br /><span className="serif-accent">pressure-tested.</span>
            </h2>
            <p className="mx-auto mt-6 max-w-md text-base text-ink-400">
              A hard question from Aiventra is cheaper than the same question from an investor.
            </p>
            <Link href="/onboarding" className="mt-10 inline-block">
              <Button size="lg" variant="accent" icon={<ArrowRight size={15} />}>Start an analysis</Button>
            </Link>
          </Reveal>
        </div>
      </section>

      {/* ---------- footer ---------- */}
      <footer className="overflow-hidden">
        <div className="mx-auto grid max-w-wide grid-cols-2 gap-10 px-6 pt-16 sm:grid-cols-4 lg:px-10">
          <div className="col-span-2">
            <Link href="/" aria-label="Aiventra home"><Logo size={22} /></Link>
            <p className="mt-4 max-w-sm text-sm text-ink-600 dark:text-ink-400">
              Reports are generated from your interview answers. Figures you never stated are
              removed before the report is produced.
            </p>
          </div>
          <div>
            <p className="label">Product</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {[["/onboarding", "Start an analysis"], ["/report/aiventra", "Sample report"], ["/dashboard", "My analyses"]].map(([h, l]) => (
                <li key={h}><Link href={h} className="text-ink-700 hover:text-ink-950 dark:text-ink-300 dark:hover:text-white">{l}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <p className="label">Account</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {[["/login", "Sign in"], ["/signup", "Create account"], ["/settings", "Settings"]].map(([h, l]) => (
                <li key={h}><Link href={h} className="text-ink-700 hover:text-ink-950 dark:text-ink-300 dark:hover:text-white">{l}</Link></li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mx-auto mt-14 flex max-w-wide items-center justify-between px-6 lg:px-10">
          <p className="label">&copy; {new Date().getFullYear()} Aiventra</p>
          <Index n="v1" />
        </div>
        <p aria-hidden="true"
          className="pointer-events-none mt-4 select-none text-center text-giant font-semibold text-ink-950/[0.06] dark:text-white/[0.05]">
          Aiventra
        </p>
      </footer>
    </div>
  );
}
