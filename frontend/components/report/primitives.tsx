"use client";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import type { Severity } from "@/lib/report-types";
import { AiLabel, Eyebrow, cn } from "@/components/ui";

export { cn, TONE, toneForScore, Chip, Card, AiLabel, ConfidenceMeter, EvidenceQuote } from "@/components/ui";

export const SEVERITY: Record<Severity, { label: string; soft: string; dot: string; edge: string }> = {
  critical: { label: "Critical", soft: "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-400", dot: "bg-rose-600", edge: "border-l-rose-500" },
  high: { label: "High", soft: "bg-orange-50 text-orange-800 dark:bg-orange-500/10 dark:text-orange-400", dot: "bg-orange-500", edge: "border-l-orange-500" },
  medium: { label: "Medium", soft: "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-400", dot: "bg-amber-500", edge: "border-l-amber-500" },
  low: { label: "Low", soft: "bg-stone-100 text-stone-600 dark:bg-stone-900 dark:text-stone-400", dot: "bg-stone-400", edge: "border-l-stone-300" },
};

/** Editorial section: numbered rule, title, generous space. No card. */
export function Section({
  id, number, title, subtitle, children, ai = true,
}: {
  id: string; number: string; title: string; subtitle?: string;
  children: React.ReactNode; ai?: boolean;
}) {
  return (
    <section id={id} className="scroll-mt-20 border-t border-stone-200 pt-8 dark:border-stone-800">
      <div className="mb-7 flex items-start justify-between gap-6">
        <div className="min-w-0">
          <div className="flex items-baseline gap-3">
            <span className="num text-micro font-semibold text-stone-300 dark:text-stone-700">{number}</span>
            <h2 className="text-h2 text-stone-900 dark:text-stone-50">{title}</h2>
          </div>
          {subtitle && <p className="measure mt-2 text-sm text-stone-500 dark:text-stone-400">{subtitle}</p>}
        </div>
        {ai && <AiLabel className="no-print mt-1 shrink-0" />}
      </div>
      {children}
    </section>
  );
}

/** Inline disclosure. A button, not a card. */
export function Disclose({
  summary, children, defaultOpen = false,
}: { summary: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="group flex w-full items-start gap-3 text-left">
        <div className="min-w-0 flex-1">{summary}</div>
        <ChevronDown size={14}
          className={cn("mt-1 shrink-0 text-stone-300 transition-transform duration-200 group-hover:text-stone-500 dark:text-stone-700", open && "rotate-180")} />
      </button>
      {open && <div className="animate-fade-in">{children}</div>}
    </div>
  );
}

export function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <Eyebrow>{label}</Eyebrow>
      <p className="mt-1 text-sm text-stone-800 dark:text-stone-200">{value}</p>
    </div>
  );
}
