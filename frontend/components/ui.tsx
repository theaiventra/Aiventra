"use client";
import { AlertCircle, Check, ChevronDown, Loader2, Sparkles } from "lucide-react";
import * as React from "react";

export function cn(...p: (string | false | null | undefined)[]) {
  return p.filter(Boolean).join(" ");
}

/* ============================ tone ============================ */

export type Tone = "good" | "caution" | "risk";
export type Confidence = "high" | "medium" | "low";

export const TONE = {
  good: {
    text: "text-emerald-700 dark:text-emerald-400",
    dot: "bg-emerald-600 dark:bg-emerald-500",
    bar: "bg-emerald-600 dark:bg-emerald-500",
    soft: "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-400",
    hex: "#059669",
  },
  caution: {
    text: "text-amber-700 dark:text-amber-400",
    dot: "bg-amber-600 dark:bg-amber-500",
    bar: "bg-amber-600 dark:bg-amber-500",
    soft: "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-400",
    hex: "#d97706",
  },
  risk: {
    text: "text-rose-700 dark:text-rose-400",
    dot: "bg-rose-600 dark:bg-rose-500",
    bar: "bg-rose-600 dark:bg-rose-500",
    soft: "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-400",
    hex: "#e11d48",
  },
} as const;

export const toneForScore = (s: number): Tone => (s >= 7 ? "good" : s >= 5 ? "caution" : "risk");

/* ============================ button ============================ */

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: React.ReactNode;
};

export function Button({
  variant = "primary", size = "md", loading, icon, className, children, disabled, ...p
}: BtnProps) {
  const variants = {
    primary:
      "bg-stone-900 text-white hover:bg-stone-800 dark:bg-stone-50 dark:text-stone-900 dark:hover:bg-white",
    secondary:
      "border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 dark:border-stone-700 dark:bg-transparent dark:text-stone-200 dark:hover:bg-stone-900",
    ghost:
      "text-stone-600 hover:bg-stone-100 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-stone-900 dark:hover:text-stone-100",
    danger: "bg-rose-600 text-white hover:bg-rose-700",
  } as const;
  const sizes = { sm: "h-8 px-3 text-sm", md: "h-9 px-4 text-sm", lg: "h-11 px-5 text-base" } as const;
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        "inline-flex select-none items-center justify-center gap-2 rounded font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-40",
        variants[variant], sizes[size], className
      )}
      {...p}
    >
      {loading ? <Loader2 size={14} className="animate-spin" /> : icon}
      {children}
    </button>
  );
}

/* ============================ surfaces ============================ */

/** Use only for interactive or detachable things. Prefer rules + spacing. */
export function Card({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-lg border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-950",
        className
      )}
      {...p}
    >
      {children}
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <hr className={cn("border-t border-stone-200 dark:border-stone-800", className)} />;
}

export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("eyebrow", className)}>{children}</p>;
}

/* ============================ chips ============================ */

export function Chip({
  className, children, tone,
}: { className?: string; children: React.ReactNode; tone?: Tone }) {
  return (
    <span className={cn(
      "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
      tone ? TONE[tone].soft : "bg-stone-100 text-stone-600 dark:bg-stone-900 dark:text-stone-400",
      className
    )}>
      {children}
    </span>
  );
}

/* ============================ form ============================ */

const field =
  "w-full rounded border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 transition-colors placeholder:text-stone-400 hover:border-stone-400 focus:border-stone-900 focus:outline-none focus:ring-0 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100 dark:hover:border-stone-600 dark:focus:border-stone-300";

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
  label, hint, error, children, optional,
}: { label: string; hint?: string; error?: string; children: React.ReactNode; optional?: boolean }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between">
        <span className="text-sm font-medium text-stone-800 dark:text-stone-200">{label}</span>
        {optional && <span className="text-xs text-stone-400">Optional</span>}
      </span>
      {hint && <span className="mt-0.5 block text-xs text-stone-500 dark:text-stone-500">{hint}</span>}
      <div className="mt-2">{children}</div>
      {error && (
        <span className="mt-1.5 flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400">
          <AlertCircle size={12} /> {error}
        </span>
      )}
    </label>
  );
}

/* ============================ states ============================ */

export function EmptyState({
  icon, title, body, action,
}: { icon?: React.ReactNode; title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      {icon && (
        <div className="mb-4 grid h-11 w-11 place-items-center rounded-lg border border-stone-200 text-stone-400 dark:border-stone-800 dark:text-stone-600">
          {icon}
        </div>
      )}
      <h3 className="text-h3 text-stone-900 dark:text-stone-100">{title}</h3>
      <p className="measure mt-1.5 text-sm text-stone-500 dark:text-stone-400">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong", body, onRetry,
}: { title?: string; body: string; onRetry?: () => void }) {
  return (
    <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-5 dark:border-rose-500/25 dark:bg-rose-500/5">
      <div className="flex items-start gap-3">
        <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-rose-900 dark:text-rose-300">{title}</p>
          <p className="mt-1 text-sm text-rose-800/80 dark:text-rose-400/80">{body}</p>
          {onRetry && (
            <button onClick={onRetry} className="mt-3 text-sm font-medium text-rose-900 underline underline-offset-4 dark:text-rose-300">
              Try again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cn("relative overflow-hidden rounded bg-stone-100 dark:bg-stone-900", className)}>
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/50 to-transparent dark:via-white/5" />
    </div>
  );
}

/* ============================ AI-specific ============================ */

export function AiLabel({ className }: { className?: string }) {
  return (
    <span className={cn(
      "inline-flex items-center gap-1 text-micro font-semibold uppercase text-blue-600 dark:text-blue-400",
      className
    )}>
      <Sparkles size={10} /> AI generated
    </span>
  );
}

export function ConfidenceMeter({ level }: { level: Confidence }) {
  const bars = { high: 3, medium: 2, low: 1 }[level];
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-500"
      title={`Model confidence: ${level}`}
    >
      <span className="flex items-end gap-[2px]" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={cn("w-[3px] rounded-[1px]", i < bars ? "bg-stone-500 dark:bg-stone-400" : "bg-stone-200 dark:bg-stone-800")}
            style={{ height: `${5 + i * 2}px` }}
          />
        ))}
      </span>
      {level} confidence
    </span>
  );
}

/** The founder's own words. Never paraphrased. */
export function EvidenceQuote({ children }: { children: React.ReactNode }) {
  return (
    <blockquote className="border-l-2 border-stone-300 pl-3 text-sm italic text-stone-600 dark:border-stone-700 dark:text-stone-400">
      &ldquo;{children}&rdquo;
      <cite className="mt-1 block not-italic text-xs text-stone-400">your words, verbatim</cite>
    </blockquote>
  );
}

export function Reasoning({ children, label = "Why this score" }: { children: React.ReactNode; label?: string }) {
  const [open, setOpen] = React.useState(false);
  return (
    <div>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 transition-colors hover:text-stone-900 dark:text-stone-500 dark:hover:text-stone-200"
      >
        {label}
        <ChevronDown size={12} className={cn("transition-transform duration-200", open && "rotate-180")} />
      </button>
      {open && (
        <div className="animate-fade-in mt-2 text-sm text-stone-600 dark:text-stone-400">{children}</div>
      )}
    </div>
  );
}

export function ProcessingState({
  stages, current,
}: { stages: { key: string; label: string }[]; current: number }) {
  return (
    <ul className="space-y-3" aria-live="polite">
      {stages.map((s, i) => {
        const state = i < current ? "done" : i === current ? "active" : "todo";
        return (
          <li key={s.key} className="flex items-center gap-3">
            <span className={cn(
              "grid h-4 w-4 shrink-0 place-items-center rounded-full border transition-colors",
              state === "done" && "border-stone-900 bg-stone-900 dark:border-stone-100 dark:bg-stone-100",
              state === "active" && "border-stone-900 dark:border-stone-100",
              state === "todo" && "border-stone-300 dark:border-stone-700"
            )}>
              {state === "done" && <Check size={9} strokeWidth={3} className="text-white dark:text-stone-900" />}
              {state === "active" && <span className="h-1.5 w-1.5 animate-pulse2 rounded-full bg-stone-900 dark:bg-stone-100" />}
            </span>
            <span className={cn(
              "text-sm transition-colors",
              state === "todo" ? "text-stone-400 dark:text-stone-600"
                : state === "active" ? "font-medium text-stone-900 dark:text-stone-100"
                : "text-stone-500 dark:text-stone-500"
            )}>
              {s.label}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/* ============================ misc ============================ */

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("h-1 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800", className)}>
      <div
        className="h-full rounded-full bg-stone-900 transition-[width] duration-500 ease-out dark:bg-stone-100"
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2">
      <span
        className="grid place-items-center rounded bg-stone-900 font-semibold text-white dark:bg-stone-50 dark:text-stone-900"
        style={{ width: size, height: size, fontSize: size * 0.5 }}
      >
        A
      </span>
      <span className="text-sm font-medium tracking-tight text-stone-900 dark:text-stone-100">Aiventra</span>
    </span>
  );
}
