"use client";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { motion, useInView } from "framer-motion";
import { useRef, useState } from "react";
import type { CategoryScore } from "@/lib/report-types";
import { CountUp } from "@/components/motion";
import { TONE, cn, toneForScore } from "@/components/ui";

/** Interactive radar. Hand-drawn SVG so the reveal and hover are fully controlled. */
export function Radar({ scores }: { scores: CategoryScore[] }) {
  const [active, setActive] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const inView = useInView(ref, { once: true, margin: "-15%" });
  const reduce = useReducedMotion();

  const size = 380, cx = size / 2, cy = size / 2, r = size / 2 - 72;
  const n = scores.length;
  const ang = (i: number) => (Math.PI * 2 * i) / n - Math.PI / 2;
  const pt = (i: number, f: number) => [cx + Math.cos(ang(i)) * r * f, cy + Math.sin(ang(i)) * r * f] as const;
  const hovered = active !== null ? scores[active] : null;
  const fraction = (value: number) => Number.isFinite(value) ? Math.max(0, Math.min(10, value)) / 10 : 0;

  return (
    <div>
      <svg ref={ref} viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[380px]" role="group"
        aria-label={scores.map((s) => `${s.label} ${s.score} of 10`).join(", ")}>
        <title>Readiness by category</title>

        {[0.25, 0.5, 0.75, 1].map((f, ri) => (
          <motion.polygon
            key={f}
            points={scores.map((_, i) => pt(i, f).join(",")).join(" ")}
            fill="none" className="stroke-ink-200 dark:stroke-ink-700" strokeWidth="1"
            initial={reduce ? false : { opacity: 0 }}
            animate={inView ? { opacity: 1 } : {}}
            transition={{ delay: 0.05 * ri, duration: 0.4 }}
          />
        ))}
        {scores.map((_, i) => {
          const [x, y] = pt(i, 1);
          return <line key={i} x1={cx} y1={cy} x2={x} y2={y} className="stroke-ink-200 dark:stroke-ink-700" strokeWidth="1" />;
        })}

        <motion.polygon
          points={scores.map((s, i) => pt(i, fraction(s.score)).join(",")).join(" ")}
          className="fill-ink-950/[0.07] stroke-ink-950 dark:fill-ink-50/[0.08] dark:stroke-ink-100"
          strokeWidth="1.5" strokeLinejoin="round"
          initial={reduce ? false : { scale: 0.4, opacity: 0 }}
          animate={inView ? { scale: 1, opacity: 1 } : {}}
          style={{ transformOrigin: "center" }}
          transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1], delay: 0.18 }}
        />

        {scores.map((s, i) => {
          const [x, y] = pt(i, fraction(s.score));
          return (
            <motion.circle
              key={s.key} cx={x} cy={y} r={active === i ? 5 : 2.5}
              fill="currentColor" className={TONE[toneForScore(s.score)].text}
              initial={reduce ? false : { scale: 0, opacity: 0 }}
              animate={inView ? { scale: 1, opacity: 1 } : {}}
              transition={{ delay: 0.5 + i * 0.04, type: "spring", stiffness: 500, damping: 30 }}
            />
          );
        })}

        {scores.map((s, i) => {
          const [lx, ly] = pt(i, 1.28);
          const anchor = Math.abs(lx - cx) < 14 ? "middle" : lx > cx ? "start" : "end";
          const on = active === i;
          return (
            <g key={s.key} role="button" tabIndex={0}
              aria-label={`${s.label}: ${s.score.toFixed(1)} out of 10. ${s.reason}`}
              aria-pressed={on}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onClick={() => setActive(i)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setActive(i);
                } else if (event.key === "Escape") {
                  setActive(null);
                }
              }}
              className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-400">
              <rect x={anchor === "end" ? lx - 88 : anchor === "middle" ? lx - 44 : lx - 2}
                y={ly - 15} width="90" height="30" fill="transparent" />
              <text x={lx} y={ly - 4} textAnchor={anchor} dominantBaseline="middle"
                className={cn("font-mono text-[9px] uppercase tracking-wider transition-colors",
                  on ? "fill-ink-950 dark:fill-ink-50" : "fill-ink-400 dark:fill-ink-400")}>
                {s.label}
              </text>
              <text x={lx} y={ly + 9} textAnchor={anchor} dominantBaseline="middle"
                className={cn("num text-[11px] font-medium", TONE[toneForScore(s.score)].text)} fill="currentColor">
                {s.score.toFixed(1)}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="mt-4 min-h-[52px] border-t border-ink-200 pt-4 dark:border-ink-800">
        <motion.p
          key={hovered?.key ?? "idle"}
          initial={{ opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}
          className="text-sm text-ink-500 dark:text-ink-400"
        >
          {hovered ? (
            <>
              <span className="font-medium text-ink-950 dark:text-ink-50">{hovered.label} — {hovered.reason}</span>{" "}
              {hovered.detail}
            </>
          ) : "Hover, tap or focus a category for the reasoning behind its score."}
        </motion.p>
      </div>
    </div>
  );
}

/** Overall score. The single largest numeral in the product. */
export function Dial({ value }: { value: number }) {
  const tone = toneForScore(value);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-10%" });
  const reduce = useReducedMotion();
  const r = 46, c = 2 * Math.PI * r;
  const progress = Number.isFinite(value) ? Math.max(0, Math.min(10, value)) / 10 : 0;
  const dash = `${progress * c} ${c - progress * c}`;

  return (
    <div ref={ref} className="relative h-[120px] w-[120px] shrink-0">
      <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90" role="img"
        aria-label={`Overall readiness ${value} out of 10`}>
        <title>Overall readiness</title>
        <circle cx="55" cy="55" r={r} fill="none" className="stroke-ink-200 dark:stroke-ink-700" strokeWidth="2" />
        <motion.circle
          cx="55" cy="55" r={r} fill="none" stroke="currentColor" className={TONE[tone].text} strokeWidth="2" strokeLinecap="round"
          strokeDasharray={dash}
          initial={reduce ? false : { strokeDasharray: `0 ${c}` }}
          animate={inView || reduce ? { strokeDasharray: dash } : {}}
          transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="num text-h1 font-medium text-ink-950 dark:text-ink-50">
          <CountUp to={value} />
        </span>
        <span className="label mt-0.5">of 10</span>
      </div>
    </div>
  );
}

export function ScoreBar({ score, delay = 0 }: { score: number; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <div className="h-px w-full overflow-hidden bg-ink-200 dark:bg-ink-800">
      <motion.div
        className={cn("h-full", TONE[toneForScore(score)].bar)}
        style={{ width: `${Number.isFinite(score) ? Math.max(0, Math.min(10, score)) * 10 : 0}%` }}
        initial={reduce ? false : { width: 0 }}
        whileInView={{ width: `${Number.isFinite(score) ? Math.max(0, Math.min(10, score)) * 10 : 0}%` }}
        viewport={{ once: true, margin: "-10%" }}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay }}
      />
    </div>
  );
}
