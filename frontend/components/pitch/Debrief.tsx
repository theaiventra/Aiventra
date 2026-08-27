"use client";
import { ArrowRight, RotateCcw } from "lucide-react";
import Link from "next/link";
import type { PitchDebrief } from "@/lib/api";
import { Button, Divider, Eyebrow, TONE, cn, toneForScore } from "@/components/ui";

export function Debrief({
  data, reportId, onRetry,
}: { data: PitchDebrief; reportId: string; onRetry: () => void }) {
  const tone = toneForScore(data.score);

  return (
    <div className="mx-auto max-w-[680px] px-6 py-14">
      <Eyebrow>After the meeting</Eyebrow>

      <div className="mt-5 flex items-start gap-8">
        <div>
          <p className={cn("num text-display font-medium", TONE[tone].text)}>{data.score.toFixed(1)}</p>
          <p className="mt-1 text-xs text-stone-400">out of 10</p>
        </div>
        <div className="flex-1 pt-2">
          <p className={cn("text-h3 font-medium", data.survived ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400")}>
            {data.survived ? "They would take a second meeting" : "They would pass"}
          </p>
          <p className="mt-1 text-sm text-stone-500">Judged on how you handled the questions, not on the business itself.</p>
        </div>
      </div>

      <p className="measure mt-7 border-l-2 border-stone-900 pl-4 text-base leading-relaxed text-stone-800 dark:border-stone-100 dark:text-stone-200">
        {data.verdict}
      </p>

      <Divider className="my-10" />

      <div className="grid gap-9 sm:grid-cols-2">
        <div>
          <Eyebrow>Handled well</Eyebrow>
          <ul className="mt-3 space-y-2.5">
            {data.handledWell.map((t, i) => (
              <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-stone-600 dark:text-stone-300">
                <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-emerald-600" />{t}
              </li>
            ))}
            {!data.handledWell.length && <li className="text-sm text-stone-400">Nothing stood out.</li>}
          </ul>
        </div>
        <div>
          <Eyebrow>Struggled with</Eyebrow>
          <ul className="mt-3 space-y-2.5">
            {data.struggledWith.map((t, i) => (
              <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-stone-600 dark:text-stone-300">
                <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-rose-600" />{t}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {data.moments.length > 0 && (
        <>
          <Divider className="my-10" />
          <Eyebrow>Moments that cost you</Eyebrow>
          <div className="mt-4 space-y-5">
            {data.moments.map((m, i) => (
              <div key={i}>
                <blockquote className="border-l-2 border-stone-300 pl-4 text-sm italic text-stone-700 dark:border-stone-700 dark:text-stone-300">
                  &ldquo;{m.quote}&rdquo;
                </blockquote>
                <p className="mt-1.5 pl-4 text-sm text-stone-500 dark:text-stone-400">{m.issue}</p>
              </div>
            ))}
          </div>
        </>
      )}

      {data.nextTime.length > 0 && (
        <>
          <Divider className="my-10" />
          <Eyebrow>Before the next meeting</Eyebrow>
          <ol className="mt-4 space-y-3">
            {data.nextTime.map((t, i) => (
              <li key={i} className="flex gap-3 text-sm leading-relaxed text-stone-600 dark:text-stone-300">
                <span className="num shrink-0 text-stone-300 dark:text-stone-700">{String(i + 1).padStart(2, "0")}</span>
                <span className="measure">{t}</span>
              </li>
            ))}
          </ol>
        </>
      )}

      <div className="mt-12 flex flex-wrap gap-2">
        <Button onClick={onRetry} icon={<RotateCcw size={14} />}>Run it again</Button>
        <Link href={`/report/${reportId}`}>
          <Button variant="secondary" icon={<ArrowRight size={14} />}>Back to report</Button>
        </Link>
      </div>
    </div>
  );
}
