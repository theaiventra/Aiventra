"use client";
import type { Screening as ScreeningData, ScreeningAnswer, ScreeningItem } from "@/lib/report-types";
import { Chip, Label, TONE, cn, toneForScore } from "@/components/ui";
import { CountUp } from "@/components/motion";
import { Disclose } from "./primitives";

/**
 * The screening checklist: yes/no questions answered from the founder's own
 * words. The model only answers yes or no and quotes the founder; the server
 * checks the quote and adds up the points. So every point here can be traced
 * to a sentence, and the same answers always give the same score.
 *
 * It says how much of the checklist is evidenced. It is not a prediction, and
 * the copy below must never read as one.
 */

const ANSWER: Record<ScreeningAnswer, { label: string; tone?: "good" | "risk" }> = {
  yes: { label: "Yes", tone: "good" },
  no: { label: "No", tone: "risk" },
  not_asked: { label: "Not asked" },
  not_checked: { label: "Not checked" },
};

function Row({ item, founder }: { item: ScreeningItem; founder: boolean }) {
  const a = ANSWER[item.answer];
  const counted = item.answer === "yes" || item.answer === "no";
  return (
    <div className="py-3.5">
      <Disclose
        summary={
          // On a phone the answer and the points share the first line and the
          // question takes the full width below; from sm up it is one row.
          <div className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-2 sm:grid-cols-[92px_1fr_auto]">
            <span><Chip tone={a.tone}>{a.label}</Chip></span>
            <span className="num font-mono text-mono-sm text-ink-400 sm:order-3"
              aria-label={counted ? `${item.points} of ${item.weight} points` : "not counted"}>
              {counted ? `${item.points} / ${item.weight}` : "—"}
            </span>
            <p className="col-span-2 min-w-0 text-sm text-ink-900 dark:text-ink-100 sm:order-2 sm:col-span-1">
              {item.question}
            </p>
          </div>
        }
      >
        <div className="measure mt-3 space-y-3 border-l border-ink-200 pl-4 dark:border-ink-800 sm:ml-[108px]">
          {item.proof && (
            <blockquote className="text-sm italic text-ink-600 dark:text-ink-400">
              &ldquo;{item.proof}&rdquo;
              <cite className="mt-1.5 block not-italic label">
                {founder ? "your words, verbatim" : "the founder's words, verbatim"}
              </cite>
            </blockquote>
          )}
          {item.answer === "no" && item.note && (
            <div>
              <Label>What is missing</Label>
              <p className="mt-1 text-sm leading-relaxed text-ink-600 dark:text-ink-300">{item.note}</p>
            </div>
          )}
          {item.answer === "not_asked" && (
            <p className="text-sm leading-relaxed text-ink-600 dark:text-ink-300">
              The interview did not ask about this, so it is left out of the score.
            </p>
          )}
          {item.answer === "not_checked" && (
            <p className="text-sm leading-relaxed text-ink-600 dark:text-ink-300">
              This could not be checked on this run, so it is left out of the score.
            </p>
          )}
          <div>
            <Label>What counts as a yes</Label>
            <p className="mt-1 text-sm leading-relaxed text-ink-600 dark:text-ink-300">{item.countsAsYes}</p>
          </div>
          {item.basedOn && <p className="text-xs text-ink-400">Based on: {item.basedOn}</p>}
        </div>
      </Disclose>
    </div>
  );
}

export function Screening({ data, mode = "founder" }: {
  data: ScreeningData; mode?: "founder" | "investor";
}) {
  const founder = mode === "founder";
  const answered = data.yes + data.no;
  const leftOut = [
    data.notAsked ? `${data.notAsked} the interview did not ask about` : "",
    data.notChecked ? `${data.notChecked} that could not be checked` : "",
  ].filter(Boolean).join(" and ");

  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
        <span className={cn("num text-h1 font-medium tabular-nums", TONE[toneForScore(data.score)].text)}>
          <CountUp to={data.score} />
          <span className="text-h3 text-ink-400"> / 10</span>
        </span>
        <p className="text-sm text-ink-600 dark:text-ink-400">
          <span className="num">{data.earned}</span> of <span className="num">{data.possible}</span> points,
          from <span className="num">{answered}</span> of <span className="num">{data.items.length}</span> questions
        </p>
      </div>

      <p className="measure mt-4 text-sm leading-relaxed text-ink-600 dark:text-ink-400">
        Each question is answered yes or no from {founder ? "your" : "the founder's"} own words.
        A yes needs an exact quote, and fixed rules add up the points, so the same answers
        always give the same score.
        {leftOut && <> Left out of the score: {leftOut}.</>}
        {" "}It shows how much of the checklist is evidenced. It does not predict success.
      </p>

      <div className="mt-10 space-y-10">
        {data.areas.map((area) => {
          const items = data.items.filter((i) => i.area === area.area);
          if (!items.length) return null;
          return (
            <div key={area.area}>
              <div className="flex items-baseline justify-between border-b border-ink-200 pb-2 dark:border-ink-800">
                <Label>{area.area}</Label>
                <span className="num font-mono text-mono-sm text-ink-400">
                  {area.possible ? `${area.earned} / ${area.possible}` : "not scored"}
                </span>
              </div>
              <div className="divide-y divide-ink-200 dark:divide-ink-800">
                {items.map((i) => <Row key={i.id} item={i} founder={founder} />)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
