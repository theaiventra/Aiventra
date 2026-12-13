"use client";
import { AnimatePresence, motion } from "framer-motion";
import { HelpCircle, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Label, cn } from "./ui";

export interface TermDef {
  term: string;
  meaning: string;
  example?: string;
}

/**
 * A word the user may not know, with its meaning one tap away.
 *
 * Deliberately click-to-open rather than hover: hover tooltips are invisible on
 * a phone, and the people most likely to need this are the least likely to
 * discover a hover affordance.
 */
export function Term({ def }: { def: TermDef }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="inline-block">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={cn(
          "inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-mono-sm uppercase transition-colors",
          open
            ? "bg-ink-950 text-ink-50 dark:bg-ink-50 dark:text-ink-950"
            : "bg-ink-100 text-ink-600 hover:bg-ink-200 dark:bg-ink-900 dark:text-ink-400 dark:hover:bg-ink-800"
        )}
      >
        {def.term}
        <HelpCircle size={10} aria-hidden="true" />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.span
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="block overflow-hidden"
          >
            <span className="mt-2 block border-l border-ink-300 pl-3 text-sm leading-relaxed text-ink-600 dark:border-ink-700 dark:text-ink-400">
              {def.meaning}
              {def.example && (
                <span className="mt-1 block text-ink-500 dark:text-ink-400">{def.example}</span>
              )}
            </span>
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

/** The row of explainable words sitting under a question. */
export function Terms({ defs }: { defs?: TermDef[] }) {
  if (!defs?.length) return null;
  return (
    <div className="mt-3 flex flex-wrap items-start gap-2">
      {defs.map((d) => <Term key={d.term} def={d} />)}
    </div>
  );
}

/* ---------------- persistent help ---------------- */

const HOW_IT_WORKS = [
  { n: 1, t: "Tell us about your idea", b: "Three short fields. No account needed." },
  { n: 2, t: "Answer some questions", b: "About the problem, who it is for, and what you have found so far. Around 15 minutes, or 5 for the short version." },
  { n: 3, t: "We read your answers", b: "Only what you actually said. Nothing is invented or assumed." },
  { n: 4, t: "You get a written report", b: "Scored, with the reasoning, and a ranked list of what to work on first." },
];

/** Small, always-available help. Explains the process and every term used. */
export function HelpPanel() {
  const [open, setOpen] = useState(false);
  const [terms, setTerms] = useState<TermDef[] | null>(null);

  useEffect(() => {
    if (!open || terms) return;
    const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
    fetch(`${base}/api/glossary`)
      .then((r) => (r.ok ? r.json() : { terms: [] }))
      .then((d) => setTerms(d.terms ?? []))
      .catch(() => setTerms([]));
  }, [open, terms]);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="inline-flex h-6 items-center gap-1.5 rounded px-2 font-mono text-mono-sm uppercase text-ink-500 dark:text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-950 dark:hover:bg-ink-900 dark:hover:text-ink-100"
      >
        <HelpCircle size={12} aria-hidden="true" /> Help
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-end bg-ink-950/25 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          >
            <motion.aside
              initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="h-full w-full max-w-[420px] overflow-y-auto border-l border-ink-200 bg-ink-50 px-7 py-6 dark:border-ink-800 dark:bg-ink-950"
              role="dialog" aria-label="Help"
            >
              <div className="flex items-start justify-between">
                <h2 className="text-h2 text-ink-950 dark:text-ink-50">How this works</h2>
                <button onClick={() => setOpen(false)} aria-label="Close help"
                  className="grid h-7 w-7 place-items-center rounded text-ink-400 hover:bg-ink-100 hover:text-ink-950 dark:hover:bg-ink-900 dark:hover:text-ink-100">
                  <X size={15} />
                </button>
              </div>

              <ol className="mt-6 space-y-5">
                {HOW_IT_WORKS.map((s) => (
                  <li key={s.n} className="flex gap-4">
                    <span className="num font-mono text-mono-sm text-ink-300 dark:text-ink-700">
                      {String(s.n).padStart(2, "0")}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-ink-950 dark:text-ink-50">{s.t}</p>
                      <p className="mt-1 text-sm leading-relaxed text-ink-600 dark:text-ink-400">{s.b}</p>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="mt-9 border-t border-ink-200 pt-6 dark:border-ink-800">
                <Label>What the words mean</Label>
                <p className="mt-2 text-sm text-ink-500 dark:text-ink-400">
                  You do not need to know any of these before you start.
                </p>
                <dl className="mt-5 space-y-5">
                  {(terms ?? []).map((t) => (
                    <div key={t.term}>
                      <dt className="font-mono text-mono-sm uppercase text-ink-950 dark:text-ink-100">{t.term}</dt>
                      <dd className="mt-1 text-sm leading-relaxed text-ink-600 dark:text-ink-400">
                        {t.meaning}
                        {t.example && <span className="mt-1 block text-ink-500 dark:text-ink-400">{t.example}</span>}
                      </dd>
                    </div>
                  ))}
                  {terms === null && <p className="text-sm text-ink-400">Loading…</p>}
                </dl>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
