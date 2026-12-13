"use client";
import { ArrowUpRight, BadgeCheck } from "lucide-react";
import Link from "next/link";
import { Chip, TONE, cn, toneForScore } from "@/components/ui";
import {
  COMMITMENT_LABEL, STAGE_LABEL, TIER_LABEL, inr, initials, shortDate,
  type StartupCardData, type Tier,
} from "@/lib/marketplace";

const TIER_TONE: Record<Tier, "good" | "caution" | "risk"> = { 1: "good", 2: "caution", 3: "risk" };

/** A round picture, or the person's initials when there is none. */
export function Avatar({ src, name, size = 36, square = false }: {
  src?: string | null; name: string; size?: number; square?: boolean;
}) {
  const shape = square ? "rounded-lg" : "rounded-full";
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} referrerPolicy="no-referrer"
      className={cn("shrink-0 object-cover", shape)} style={{ width: size, height: size }} />;
  }
  return (
    <span aria-hidden="true"
      className={cn("grid shrink-0 place-items-center bg-ink-950 font-medium text-white dark:bg-ink-100 dark:text-ink-950", shape)}
      style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials(name)}
    </span>
  );
}

export function TierChip({ tier }: { tier: Tier | null }) {
  if (!tier) return <Chip>No report</Chip>;
  return <Chip tone={TIER_TONE[tier]}>{TIER_LABEL[tier]}</Chip>;
}

export function ScoreBadge({ overall, size = "md" }: { overall: number | null; size?: "md" | "lg" }) {
  if (overall === null || overall === undefined) return null;
  const tone = toneForScore(overall);
  return (
    <span className={cn("num font-medium tabular-nums", TONE[tone].text, size === "lg" ? "text-display" : "text-h2")}>
      {overall.toFixed(1)}
      <span className={cn("ml-1 text-ink-400", size === "lg" ? "text-h3" : "text-sm")}>/10</span>
    </span>
  );
}

/** The label every sample carries, on its card and its page. */
export function SampleChip() {
  return (
    <Chip className="bg-accent-500/10 text-accent-700 dark:bg-accent-400/10 dark:text-accent-300">Sample</Chip>
  );
}

/**
 * What an investor scrolls through. With href it is a link to the startup's
 * page; without (the founder's preview) it is just the card.
 */
export function StartupCard({ data, href, sample = false }: {
  data: StartupCardData; href?: string; sample?: boolean;
}) {
  const inner = (
    <div className={cn(
      "group flex h-full flex-col rounded-xl border border-ink-200/70 bg-white p-5 transition-[border-color,box-shadow] dark:border-ink-800 dark:bg-ink-900/50",
      href && "hover:border-ink-300 hover:shadow-lift dark:hover:border-ink-700"
    )}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar src={data.logoUrl} name={data.name} size={44} square />
          <div className="min-w-0">
            <p className="truncate text-h3 font-medium text-ink-950 dark:text-ink-50">{data.name || "Untitled"}</p>
            <p className="truncate text-xs text-ink-500 dark:text-ink-400">
              {[data.sector, STAGE_LABEL[data.stage] ?? data.stage, data.city].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <ScoreBadge overall={data.overall} />
          {!sample && data.reportIntegrity !== "verified" && data.overall !== null && (
            <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">Unverified report origin</p>
          )}
        </div>
      </div>

      <p className="mt-4 line-clamp-2 text-sm leading-relaxed text-ink-700 dark:text-ink-300">
        {data.oneLiner || data.headline}
      </p>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {sample && <SampleChip />}
        <TierChip tier={data.tier} />
        {data.raising && (
          <Chip>Raising{data.raiseAmountInr ? ` ${inr(data.raiseAmountInr)}` : ""}</Chip>
        )}
        {data.tractionVerified
          ? <Chip tone="good"><BadgeCheck size={11} /> Revenue verified</Chip>
          : <Chip>Not verified</Chip>}
        {data.dpiitRecognised && <Chip>DPIIT</Chip>}
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-ink-200/70 pt-4 dark:border-ink-800" style={{ marginTop: "1.25rem" }}>
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar src={data.founder.photoUrl} name={data.founder.name || "?"} size={28} />
          <div className="min-w-0">
            <p className="truncate text-sm text-ink-900 dark:text-ink-100">{data.founder.name || "Founder"}</p>
            <p className="truncate text-xs text-ink-500 dark:text-ink-400">
              {[data.founder.role, data.founder.commitment ? COMMITMENT_LABEL[data.founder.commitment] : ""]
                .filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        {href ? (
          <ArrowUpRight size={16} className="shrink-0 text-ink-400 transition-colors group-hover:text-ink-900 dark:group-hover:text-ink-100" />
        ) : (
          data.reportDate && <span className="shrink-0 text-xs text-ink-400">Report {shortDate(data.reportDate)}</span>
        )}
      </div>
    </div>
  );
  return href ? <Link href={href} className="block h-full">{inner}</Link> : inner;
}
