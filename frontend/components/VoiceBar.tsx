"use client";
import { cn } from "./ui";
import type { VoicePhase } from "@/lib/useVoice";

export function VoiceBar({
  phase, transcript, error, remaining, total, level = 0,
  onCancel, onStopListening, onInterrupt,
}: {
  phase: VoicePhase; transcript: string; error: string | null;
  remaining: number; total: number; level?: number;
  onCancel: () => void; onStopListening: () => void; onInterrupt: () => void;
}) {
  if (phase === "off") return null;
  const seconds = Math.ceil(remaining / 1000);
  const pct = total > 0 ? (remaining / total) * 100 : 0;

  if (phase === "error") {
    return (
      <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-400">
        {error}
      </p>
    );
  }

  if (phase === "speaking") {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-stone-200 px-3 py-2 dark:border-stone-800">
        <span className="flex items-end gap-0.5" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="w-0.5 animate-pulse2 rounded-full bg-stone-500"
              style={{ height: `${7 + (i % 2) * 5}px`, animationDelay: `${i * 0.12}s` }} />
          ))}
        </span>
        <p className="flex-1 text-sm text-stone-600 dark:text-stone-400">Speaking…</p>
        <button onClick={onInterrupt} className="text-xs font-medium text-stone-900 underline underline-offset-4 dark:text-stone-200">
          Skip
        </button>
      </div>
    );
  }

  if (phase === "listening") {
    return (
      <div className="rounded-lg border border-stone-300 px-3 py-2.5 dark:border-stone-700">
        <div className="flex items-center gap-2.5">
          <span className="flex h-4 items-center gap-[2px]" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="w-[2px] rounded-full bg-emerald-600 transition-[height] duration-75 dark:bg-emerald-400"
                style={{ height: `${Math.max(3, Math.min(16, 3 + level * 26 * (0.7 + (i % 2) * 0.3)))}px` }} />
            ))}
          </span>
          <p className="flex-1 text-sm font-medium text-stone-900 dark:text-stone-100">Listening</p>
          <button onClick={onStopListening} className="text-xs font-medium text-stone-500 underline underline-offset-4 hover:text-stone-900 dark:hover:text-stone-200">
            Done
          </button>
        </div>
        <p className={cn("mt-1.5 text-sm", transcript ? "text-stone-700 dark:text-stone-300" : "text-stone-400")}>
          {transcript || "Start speaking when you're ready."}
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50/60 px-3 py-2.5 dark:border-amber-500/30 dark:bg-amber-500/5">
      <div className="flex items-center gap-3">
        <span className="num text-sm font-medium text-amber-900 dark:text-amber-400">Sending in {seconds}s</span>
        <div className="h-0.5 flex-1 overflow-hidden rounded-full bg-amber-200 dark:bg-amber-500/20">
          <div className="h-full bg-amber-600 transition-[width] duration-100 dark:bg-amber-500" style={{ width: `${pct}%` }} />
        </div>
        <button onClick={onCancel} className="text-xs font-medium text-amber-900 underline underline-offset-4 dark:text-amber-400">
          Cancel &amp; edit
        </button>
      </div>
      <p className="mt-1.5 text-sm text-stone-700 dark:text-stone-300">{transcript}</p>
    </div>
  );
}
