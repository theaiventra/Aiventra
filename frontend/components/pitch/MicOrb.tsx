"use client";
import { Mic, MicOff } from "lucide-react";
import { useEffect, useRef } from "react";
import type { PitchState } from "@/lib/usePitch";
import { cn } from "@/components/ui";

const BARS = 5;

/**
 * The focal point of the room. When listening, the bars are driven by real
 * microphone amplitude, so it responds to your actual voice rather than
 * animating on a timer.
 */
export function MicOrb({
  state, level, muted, onToggle,
}: { state: PitchState; level: number; muted: boolean; onToggle: () => void }) {
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const phase = useRef(0);
  const raf = useRef(0);

  useEffect(() => {
    const tick = () => {
      phase.current += 0.14;
      for (let i = 0; i < BARS; i++) {
        const el = bars.current[i];
        if (!el) continue;
        let h: number;
        if (muted || state === "idle") {
          h = 4;
        } else if (state === "listening") {
          // real amplitude, with a slight per-bar offset so it reads as a waveform
          const offset = Math.sin(phase.current + i * 0.9) * 0.22 + 0.78;
          h = 4 + level * 30 * offset;
        } else if (state === "investor-speaking") {
          h = 6 + (Math.sin(phase.current * 1.7 + i * 0.8) * 0.5 + 0.5) * 18;
        } else {
          h = 4 + (Math.sin(phase.current * 0.9 + i) * 0.5 + 0.5) * 4;
        }
        el.style.height = `${Math.max(4, Math.min(34, h))}px`;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [level, state, muted]);

  const label =
    muted ? "Muted" :
    state === "investor-speaking" ? "Investor speaking" :
    state === "listening" ? "Listening" :
    state === "thinking" ? "Thinking" : "Paused";

  const ring =
    muted ? "border-ink-300 bg-ink-100 dark:border-ink-700 dark:bg-ink-900"
    : state === "listening" ? "border-emerald-500/70 bg-white dark:bg-ink-950"
    : state === "investor-speaking" ? "border-ink-900 bg-ink-900 dark:border-ink-100 dark:bg-ink-100"
    : "border-ink-300 bg-white dark:border-ink-700 dark:bg-ink-950";

  const barColour =
    state === "investor-speaking" ? "bg-white dark:bg-ink-900"
    : state === "listening" ? "bg-emerald-600 dark:bg-emerald-400"
    : "bg-ink-400 dark:bg-ink-600";

  return (
    <div className="flex flex-col items-center gap-3">
      <button
        onClick={onToggle}
        aria-label={muted ? "Unmute microphone" : "Mute microphone"}
        className={cn(
          "relative grid h-24 w-24 place-items-center rounded-full border-2 transition-colors duration-300",
          ring
        )}
      >
        {/* halo scales with your voice */}
        {state === "listening" && !muted && (
          <span
            className="pointer-events-none absolute inset-0 rounded-full border border-emerald-500/40 transition-transform duration-75"
            style={{ transform: `scale(${1 + level * 0.35})`, opacity: 0.25 + level * 0.55 }}
          />
        )}

        {muted ? (
          <MicOff size={22} className="text-ink-400" />
        ) : state === "thinking" ? (
          <span className="flex gap-1.5" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-1.5 w-1.5 animate-pulse2 rounded-full bg-ink-400"
                style={{ animationDelay: `${i * 0.16}s` }} />
            ))}
          </span>
        ) : state === "idle" ? (
          <Mic size={22} className="text-ink-500 dark:text-ink-400" />
        ) : (
          <span className="flex h-9 items-center gap-[3px]" aria-hidden="true">
            {Array.from({ length: BARS }).map((_, i) => (
              <span
                key={i}
                ref={(el) => { bars.current[i] = el; }}
                className={cn("w-[3px] rounded-full", barColour)}
                style={{ height: 4 }}
              />
            ))}
          </span>
        )}
      </button>
      <p className="text-xs text-ink-500 dark:text-ink-500" aria-live="polite">{label}</p>
    </div>
  );
}
