"use client";
import { Mic, RotateCcw, Square } from "lucide-react";
import type { VoicePhase } from "@/lib/useVoice";

/** What voice mode is doing right now, sitting just above the answer box.
    The words themselves appear in the box, where they can be edited. */
export function VoiceBar({
  phase, error, level = 0, onStopListening, onInterrupt, onListen,
}: {
  phase: VoicePhase; error: string | null; level?: number;
  onStopListening: () => void; onInterrupt: () => void; onListen: () => void;
}) {
  const link =
    "inline-flex items-center gap-1.5 text-xs font-medium text-ink-700 underline underline-offset-4 " +
    "hover:text-ink-950 dark:text-ink-300 dark:hover:text-ink-50";

  if (phase === "off" || phase === "waiting") return null;

  if (phase === "error") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-rose-50 px-3 py-2 dark:bg-rose-500/10">
        <p className="text-sm text-rose-800 dark:text-rose-400">{error}</p>
        <button onClick={onListen} className={link}><RotateCcw size={12} /> Try again</button>
      </div>
    );
  }

  if (phase === "speaking") {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-ink-200 px-3 py-2 dark:border-ink-800">
        <span className="flex items-end gap-0.5" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="w-0.5 animate-pulse2 rounded-full bg-ink-500"
              style={{ height: `${7 + (i % 2) * 5}px`, animationDelay: `${i * 0.12}s` }} />
          ))}
        </span>
        <p className="flex-1 text-sm text-ink-600 dark:text-ink-400">Reading the question aloud…</p>
        <button onClick={onInterrupt} className={link}>Skip</button>
      </div>
    );
  }

  if (phase === "listening") {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-emerald-600/40 bg-emerald-50/50 px-3 py-2 dark:border-emerald-400/30 dark:bg-emerald-500/5">
        <span className="flex h-4 items-center gap-[2px]" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="w-[2px] rounded-full bg-emerald-600 transition-[height] duration-75 dark:bg-emerald-400"
              style={{ height: `${Math.max(3, Math.min(16, 3 + level * 26 * (0.7 + (i % 2) * 0.3)))}px` }} />
          ))}
        </span>
        <p className="flex-1 text-sm text-ink-800 dark:text-ink-200">
          <span className="font-medium">Listening.</span>{" "}
          <span className="text-ink-500 dark:text-ink-400">Your words appear in the box below.</span>
        </p>
        <button onClick={onStopListening} className={link}><Square size={10} /> Stop</button>
      </div>
    );
  }

  // review: heard, waiting for the founder
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-ink-200 px-3 py-2 dark:border-ink-800">
      <p className="flex-1 text-sm text-ink-700 dark:text-ink-300">
        Check your answer, fix anything misheard, then press <kbd className="font-mono text-xs">Enter</kbd> to send.
      </p>
      <button onClick={onListen} className={link}><Mic size={12} /> Speak more</button>
    </div>
  );
}
