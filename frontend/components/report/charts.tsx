"use client";
import { useState } from "react";
import type { CategoryScore } from "@/lib/report-types";
import { TONE, cn, toneForScore } from "@/components/ui";

export function Radar({ scores }: { scores: CategoryScore[] }) {
  const [active, setActive] = useState<number | null>(null);
  const size = 400, cx = size / 2, cy = size / 2, r = size / 2 - 74;
  const n = scores.length;
  const ang = (i: number) => (Math.PI * 2 * i) / n - Math.PI / 2;
  const pt = (i: number, f: number) => [cx + Math.cos(ang(i)) * r * f, cy + Math.sin(ang(i)) * r * f] as const;
  const hovered = active !== null ? scores[active] : null;

  return (
    <div>
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[400px]" role="img"
        aria-label={`Scores: ${scores.map((s) => `${s.label} ${s.score} of 10`).join(", ")}`}>
        <title>Readiness by category</title>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <polygon key={f} points={scores.map((_, i) => pt(i, f).join(",")).join(" ")}
            fill="none" className="stroke-stone-200 dark:stroke-stone-800" strokeWidth="1" />
        ))}
        {scores.map((_, i) => {
          const [x, y] = pt(i, 1);
          return <line key={i} x1={cx} y1={cy} x2={x} y2={y} className="stroke-stone-200 dark:stroke-stone-800" strokeWidth="1" />;
        })}
        <polygon points={scores.map((s, i) => pt(i, s.score / 10).join(",")).join(" ")}
          className="fill-stone-900/10 stroke-stone-900 dark:fill-stone-100/10 dark:stroke-stone-100"
          strokeWidth="1.5" strokeLinejoin="round" />
        {scores.map((s, i) => {
          const [x, y] = pt(i, s.score / 10);
          return <circle key={s.key} cx={x} cy={y} r={active === i ? 5 : 3} fill={TONE[toneForScore(s.score)].hex}
            className="transition-all duration-150" />;
        })}
        {scores.map((s, i) => {
          const [lx, ly] = pt(i, 1.26);
          const anchor = Math.abs(lx - cx) < 14 ? "middle" : lx > cx ? "start" : "end";
          return (
            <g key={s.key} onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)} className="cursor-default">
              <rect x={anchor === "end" ? lx - 90 : anchor === "middle" ? lx - 45 : lx - 2} y={ly - 15} width="92" height="30" fill="transparent" />
              <text x={lx} y={ly - 4} textAnchor={anchor} dominantBaseline="middle"
                className={cn("text-[10px]", active === i ? "fill-stone-900 dark:fill-stone-100" : "fill-stone-500 dark:fill-stone-500")}>
                {s.label}
              </text>
              <text x={lx} y={ly + 8} textAnchor={anchor} dominantBaseline="middle"
                className="num text-[10px] font-semibold" fill={TONE[toneForScore(s.score)].hex}>
                {s.score.toFixed(1)}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="mt-3 min-h-[54px] border-t border-stone-200 pt-3 text-sm text-stone-500 dark:border-stone-800 dark:text-stone-400">
        {hovered ? <><span className="font-medium text-stone-900 dark:text-stone-100">{hovered.label} — {hovered.reason}</span> {hovered.detail}</>
          : "Hover a category for the reasoning behind its score."}
      </p>
    </div>
  );
}

export function Dial({ value }: { value: number }) {
  const tone = toneForScore(value);
  const r = 54, c = 2 * Math.PI * r, filled = (value / 10) * c;
  return (
    <div className="relative h-32 w-32 shrink-0">
      <svg viewBox="0 0 130 130" className="h-full w-full -rotate-90" role="img" aria-label={`Overall readiness ${value} out of 10`}>
        <title>Overall readiness</title>
        <circle cx="65" cy="65" r={r} fill="none" className="stroke-stone-200 dark:stroke-stone-800" strokeWidth="6" />
        <circle cx="65" cy="65" r={r} fill="none" stroke={TONE[tone].hex} strokeWidth="6" strokeLinecap="round"
          strokeDasharray={`${filled} ${c - filled}`} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="num text-h1 font-medium text-stone-900 dark:text-stone-50">{value.toFixed(1)}</span>
        <span className="text-micro uppercase text-stone-400">of 10</span>
      </div>
    </div>
  );
}

export function ScoreBar({ score }: { score: number }) {
  return (
    <div className="h-[3px] w-full overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800">
      <div className={cn("h-full rounded-full", TONE[toneForScore(score)].bar)} style={{ width: `${score * 10}%` }} />
    </div>
  );
}
