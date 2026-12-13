"use client";
import { motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import type { Severity } from "@/lib/report-types";
import { AiLabel, Index, Label, cn } from "@/components/ui";
import { Reveal } from "@/components/motion";

export { cn, TONE, toneForScore, Chip, Card, AiLabel, ConfidenceMeter, EvidenceQuote, Index, Label } from "@/components/ui";

export const SEVERITY: Record<Severity, { label: string; soft: string; dot: string; edge: string }> = {
  critical: { label: "Critical", soft: "bg-rose-50 text-rose-900 dark:bg-rose-500/10 dark:text-rose-300", dot: "bg-rose-600", edge: "border-l-rose-600" },
  high: { label: "High", soft: "bg-orange-50 text-orange-900 dark:bg-orange-500/10 dark:text-orange-300", dot: "bg-orange-500", edge: "border-l-orange-500" },
  medium: { label: "Medium", soft: "bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-300", dot: "bg-amber-500", edge: "border-l-amber-500" },
  low: { label: "Low", soft: "bg-ink-100 text-ink-600 dark:bg-ink-900 dark:text-ink-400", dot: "bg-ink-400", edge: "border-l-ink-300" },
};

/**
 * A numbered dossier section. The index sits in the left margin like a
 * reference mark, not inside a card header.
 */
export function Section({
  id, number, title, subtitle, children, ai = true,
}: {
  id: string; number: string; title: string; subtitle?: string;
  children: React.ReactNode; ai?: boolean;
}) {
  return (
    <section id={id} className="scroll-mt-36 xl:scroll-mt-24 border-t border-ink-200 pt-10 dark:border-ink-800">
      <Reveal>
        <div className="grid grid-cols-12 gap-x-6 gap-y-3 pb-9">
          <div className="col-span-12 flex items-baseline gap-5 lg:col-span-7">
            <Index n={number} />
            <div className="min-w-0">
              <h2 className="text-h1 text-ink-950 dark:text-ink-50">{title}</h2>
              {subtitle && <p className="measure mt-3 text-sm text-ink-500 dark:text-ink-400">{subtitle}</p>}
            </div>
          </div>
          {ai && (
            <div className="col-span-12 lg:col-span-3 lg:col-start-10 lg:text-right">
              <AiLabel className="no-print" />
            </div>
          )}
        </div>
      </Reveal>
      {children}
    </section>
  );
}

/** Inline disclosure. Height animates; nothing pops. */
export function Disclose({
  summary, children, defaultOpen = false,
}: { summary: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="group flex w-full items-start gap-4 text-left">
        <div className="min-w-0 flex-1">{summary}</div>
        <ChevronDown size={14}
          className={cn(
            "mt-1 shrink-0 text-ink-300 transition-all duration-300 group-hover:text-ink-600 dark:text-ink-700",
            open && "rotate-180"
          )} />
      </button>
      <motion.div
        initial={false}
        animate={{ height: open ? "auto" : 0, opacity: open ? 1 : 0 }}
        transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
        className="overflow-hidden"
      >
        {children}
      </motion.div>
    </div>
  );
}

export function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <Label>{label}</Label>
      <p className="mt-2 text-sm text-ink-900 dark:text-ink-200">{value}</p>
    </div>
  );
}
