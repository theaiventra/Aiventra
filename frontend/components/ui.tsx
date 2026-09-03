"use client";
import { AlertCircle, Check, ChevronDown, Loader2 } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import * as React from "react";
import { quick, spring } from "@/lib/motion";

export function cn(...p: (string | false | null | undefined)[]) {
  return p.filter(Boolean).join(" ");
}

/* ============================ tone ============================
   The ONLY colour in the interface. Chrome is monochrome by design, so a
   score is the only thing on screen that is ever coloured. */

export type Tone = "good" | "caution" | "risk";
export type Confidence = "high" | "medium" | "low";

export const TONE = {
  good: {
    text: "text-emerald-700 dark:text-emerald-400",
    dot: "bg-emerald-600 dark:bg-emerald-400",
    bar: "bg-emerald-600 dark:bg-emerald-400",
    soft: "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300",
    hex: "#047857",
  },
  caution: {
    text: "text-amber-700 dark:text-amber-400",
    dot: "bg-amber-600 dark:bg-amber-400",
    bar: "bg-amber-600 dark:bg-amber-400",
    soft: "bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-300",
    hex: "#b45309",
  },
  risk: {
    text: "text-rose-700 dark:text-rose-400",
    dot: "bg-rose-600 dark:bg-rose-400",
    bar: "bg-rose-600 dark:bg-rose-400",
    soft: "bg-rose-50 text-rose-900 dark:bg-rose-500/10 dark:text-rose-300",
    hex: "#be123c",
  },
} as const;

export const toneForScore = (s: number): Tone => (s >= 7 ? "good" : s >= 5 ? "caution" : "risk");

/* ============================ button ============================ */

type BtnProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onAnimationStart" | "onDragStart" | "onDragEnd" | "onDrag"> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: React.ReactNode;
};

export function Button({
  variant = "primary", size = "md", loading, icon, className, children, disabled, ...p
}: BtnProps) {
  const reduce = useReducedMotion();
  const variants = {
    primary:
      "bg-ink-950 text-ink-50 hover:bg-ink-800 dark:bg-ink-50 dark:text-ink-950 dark:hover:bg-white",
    secondary:
      "border border-ink-300 text-ink-800 hover:border-ink-950 hover:bg-ink-100/60 dark:border-ink-700 dark:text-ink-200 dark:hover:border-ink-400 dark:hover:bg-ink-900",
    ghost:
      "text-ink-500 hover:bg-ink-100 hover:text-ink-950 dark:text-ink-400 dark:hover:bg-ink-900 dark:hover:text-ink-50",
    danger: "bg-rose-700 text-white hover:bg-rose-800",
  } as const;
  const sizes = {
    sm: "h-8 px-3 text-xs gap-1.5",
    md: "h-9 px-4 text-sm gap-2",
    lg: "h-11 px-5 text-sm gap-2",
  } as const;

  const inert = disabled || loading;
  return (
    <motion.button
      disabled={inert}
      whileHover={reduce || inert ? undefined : { y: -1 }}
      whileTap={reduce || inert ? undefined : { scale: 0.985, y: 0 }}
      transition={spring}
      className={cn(
        "inline-flex select-none items-center justify-center rounded font-medium",
        "transition-colors duration-150 disabled:pointer-events-none disabled:opacity-35",
        variants[variant], sizes[size], className
      )}
      {...(p as React.ComponentProps<typeof motion.button>)}
    >
      {loading ? <Loader2 size={13} className="animate-spin" /> : icon}
      {children}
    </motion.button>
  );
}

/* ============================ surfaces ============================
   Cards are rare on purpose. Structure comes from rules and space. */

export function Card({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-lg border border-ink-200 bg-white dark:border-ink-800 dark:bg-ink-900/40",
        className
      )}
      {...p}
    >
      {children}
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <hr className={cn("border-t border-ink-200 dark:border-ink-800", className)} />;
}

/** The mono second voice. Every label in the product uses this. */
export function Label({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("label", className)}>{children}</p>;
}
/** Back-compat alias: older screens still import Eyebrow. */
export const Eyebrow = Label;


/** Monospace index number, e.g. 03 — used to number sections and items. */
export function Index({ n, className }: { n: number | string; className?: string }) {
  const s = typeof n === "number" ? String(n).padStart(2, "0") : n;
  return (
    <span className={cn("num font-mono text-mono-sm text-ink-300 dark:text-ink-700", className)}>
      {s}
    </span>
  );
}

export function Chip({
  className, children, tone,
}: { className?: string; children: React.ReactNode; tone?: Tone }) {
  return (
    <span className={cn(
      "inline-flex items-center gap-1.5 rounded-full px-2 py-[3px] font-mono text-mono-sm uppercase",
      tone ? TONE[tone].soft : "bg-ink-100 text-ink-600 dark:bg-ink-900 dark:text-ink-400",
      className
    )}>
      {children}
    </span>
  );
}

/* ============================ form ============================ */

const field =
  "w-full rounded border border-ink-300 bg-transparent px-3 py-2 text-sm text-ink-950 " +
  "transition-[border-color,box-shadow] duration-150 " +
  "hover:border-ink-400 focus:border-ink-950 focus:shadow-hair focus:outline-none focus:ring-0 " +
  "dark:border-ink-700 dark:text-ink-50 dark:hover:border-ink-600 dark:focus:border-ink-300";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...p }, ref) { return <input ref={ref} className={cn(field, className)} {...p} />; }
);

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...p }, ref) { return <textarea ref={ref} className={cn(field, "resize-none", className)} {...p} />; }
);

export function Select({ className, children, ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(field, "cursor-pointer pr-8")} {...p}>{children}</select>;
}

export function Field({
  label, hint, example, error, children, optional,
}: {
  label: string; hint?: string; example?: string; error?: string;
  children: React.ReactNode; optional?: boolean;
}) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-ink-900 dark:text-ink-100">{label}</span>
        {optional && <span className="label">Optional</span>}
      </span>
      {hint && <span className="mt-1 block text-xs text-ink-500">{hint}</span>}
      <div className="mt-2">{children}</div>
      {/* A worked example teaches the shape of a good answer far faster than
          instructions do. Shown always, not just on focus — people who are
          unsure are exactly the ones who never focus the field. */}
      {example && (
        <span className="mt-1.5 block text-xs leading-relaxed text-ink-400 dark:text-ink-500">
          Example: <span className="italic">{example}</span>
        </span>
      )}
      {error && (
        <motion.span
          initial={{ opacity: 0, y: -3 }} animate={{ opacity: 1, y: 0 }} transition={quick}
          className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-700 dark:text-rose-400"
        >
          <AlertCircle size={12} /> {error}
        </motion.span>
      )}
    </label>
  );
}

/* ============================ states ============================ */

export function EmptyState({
  title, body, action,
}: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="py-20">
      <div className="mx-auto max-w-sm text-center">
        <div className="mx-auto mb-6 h-px w-12 bg-ink-300 dark:bg-ink-700" />
        <h3 className="text-h2 text-ink-950 dark:text-ink-50">{title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-ink-500">{body}</p>
        {action && <div className="mt-7">{action}</div>}
      </div>
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong", body, onRetry,
}: { title?: string; body: string; onRetry?: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={quick}
      className="border-l-2 border-rose-600 py-3 pl-4"
    >
      <p className="text-sm font-medium text-ink-950 dark:text-ink-50">{title}</p>
      <p className="mt-1 text-sm text-ink-600 dark:text-ink-400">{body}</p>
      {onRetry && (
        <button onClick={onRetry}
          className="mt-2 font-mono text-mono-sm uppercase text-ink-950 underline underline-offset-4 dark:text-ink-100">
          Retry
        </button>
      )}
    </motion.div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cn("relative overflow-hidden rounded bg-ink-100 dark:bg-ink-900", className)}>
      <motion.div
        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/60 to-transparent dark:via-white/[0.04]"
        animate={{ x: ["-100%", "100%"] }}
        transition={{ duration: 1.4, repeat: Infinity, ease: "linear" }}
      />
    </div>
  );
}

/* ============================ AI-specific ============================ */

export function AiLabel({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 label", className)}>
      <span className="h-1 w-1 rounded-full bg-ink-400" aria-hidden="true" />
      AI generated
    </span>
  );
}

export function ConfidenceMeter({ level }: { level: Confidence }) {
  const bars = { high: 3, medium: 2, low: 1 }[level];
  return (
    <span className="inline-flex items-center gap-1.5 label" title={`Model confidence: ${level}`}>
      <span className="flex items-end gap-[2px]" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            initial={{ scaleY: 0.3, opacity: 0.4 }}
            whileInView={{ scaleY: 1, opacity: i < bars ? 1 : 0.25 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.06, ...spring }}
            className={cn("w-[2px] origin-bottom rounded-sm",
              i < bars ? "bg-ink-500 dark:bg-ink-400" : "bg-ink-300 dark:bg-ink-800")}
            style={{ height: `${4 + i * 2}px` }}
          />
        ))}
      </span>
      {level}
    </span>
  );
}

export function EvidenceQuote({ children }: { children: React.ReactNode }) {
  return (
    <blockquote className="border-l border-ink-300 pl-4 text-sm italic text-ink-600 dark:border-ink-700 dark:text-ink-400">
      &ldquo;{children}&rdquo;
      <cite className="mt-1.5 block not-italic label">your words, verbatim</cite>
    </blockquote>
  );
}

export function Reasoning({ children, label = "Why this score" }: { children: React.ReactNode; label?: string }) {
  const [open, setOpen] = React.useState(false);
  return (
    <div>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="group inline-flex items-center gap-1.5 label transition-colors hover:text-ink-950 dark:hover:text-ink-100">
        {label}
        <ChevronDown size={11} className={cn("transition-transform duration-200", open && "rotate-180")} />
      </button>
      <motion.div
        initial={false}
        animate={{ height: open ? "auto" : 0, opacity: open ? 1 : 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="overflow-hidden"
      >
        <div className="pt-2 text-sm text-ink-600 dark:text-ink-400">{children}</div>
      </motion.div>
    </div>
  );
}

export function ProcessingState({
  stages, current,
}: { stages: { key: string; label: string }[]; current: number }) {
  return (
    <ul className="space-y-4" aria-live="polite">
      {stages.map((s, i) => {
        const state = i < current ? "done" : i === current ? "active" : "todo";
        return (
          <li key={s.key} className="flex items-center gap-4">
            <span className="num font-mono text-mono-sm text-ink-300 dark:text-ink-700">
              {String(i + 1).padStart(2, "0")}
            </span>
            <span className={cn(
              "grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full border transition-colors duration-300",
              state === "done" && "border-ink-950 bg-ink-950 dark:border-ink-100 dark:bg-ink-100",
              state === "active" && "border-ink-950 dark:border-ink-100",
              state === "todo" && "border-ink-300 dark:border-ink-800"
            )}>
              {state === "done" && <Check size={8} strokeWidth={3.5} className="text-ink-50 dark:text-ink-950" />}
              {state === "active" && (
                <motion.span
                  className="h-1.5 w-1.5 rounded-full bg-ink-950 dark:bg-ink-100"
                  animate={{ opacity: [0.3, 1, 0.3] }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
                />
              )}
            </span>
            <span className={cn("text-sm transition-colors duration-300",
              state === "todo" ? "text-ink-400 dark:text-ink-600"
                : state === "active" ? "font-medium text-ink-950 dark:text-ink-50"
                : "text-ink-500")}>
              {s.label}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("h-px w-full overflow-hidden bg-ink-200 dark:bg-ink-800", className)}>
      <motion.div
        className="h-full bg-ink-950 dark:bg-ink-100"
        animate={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      />
    </div>
  );
}

/** Wordmark. The dot is the only piece of brand furniture in the product. */
export function Logo({ size = 24 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="relative grid place-items-center" style={{ width: size, height: size }}>
        <span className="absolute inset-0 rounded-[3px] bg-ink-950 dark:bg-ink-50" />
        <span className="absolute h-1 w-1 rounded-full bg-ink-50 dark:bg-ink-950" />
      </span>
      <span className="text-sm font-medium tracking-tight text-ink-950 dark:text-ink-50">Aiventra</span>
    </span>
  );
}
