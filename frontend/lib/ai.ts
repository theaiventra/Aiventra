/**
 * The Claude model chosen in Settings → AI model.
 *
 * Kept in this browser and sent with every API call as headers. The server
 * decides whether to honour it (its passcode), and it only accepts keys from
 * its own fixed list, so nothing here can point it at an arbitrary model.
 */
export type ModelKey = "opus" | "sonnet" | "haiku";
export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export interface AiChoice {
  /** Writes the questions, the follow-ups and the report. */
  model?: ModelKey;
  modelEffort?: Effort;
  /** Judges each answer and decides whether to follow up. */
  checker?: ModelKey;
  checkerEffort?: Effort;
  passcode?: string;
}

export interface ModelOption { key: ModelKey; label: string; note: string }

export interface ModelInfo {
  /** off: nobody may choose. passcode: only with the passcode. open: anyone. */
  mode: "off" | "passcode" | "open";
  unlocked: boolean;
  models: ModelOption[];
  efforts: Effort[];
  defaults: { model: string; checker: string; effort: string };
}

export const EFFORT_LABEL: Record<Effort, string> = {
  low: "Low", medium: "Medium", high: "High", xhigh: "XHigh", max: "Max",
};

export const EFFORT_NOTE: Record<Effort, string> = {
  low: "Quickest and cheapest. Enough for most interview turns.",
  medium: "A little more thought on every call.",
  high: "Slower. Better on hard reasoning and strict instructions.",
  xhigh: "Slow. For a report where depth matters most.",
  max: "Slowest and most expensive. Usually only a small gain over XHigh.",
};

const SHORT: Record<ModelKey, string> = { opus: "Opus 5.5", sonnet: "Sonnet 5.5", haiku: "Haiku 5.5" };

const KEY = "aiventra:ai";
/** Fired on this window when the choice changes, so open screens can update. */
export const AI_EVENT = "aiventra:ai";

export function loadAiChoice(): AiChoice {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(KEY) || "{}") as AiChoice;
  } catch {
    return {};
  }
}

export function saveAiChoice(c: AiChoice) {
  if (typeof window === "undefined") return;
  try {
    const clean = Object.fromEntries(Object.entries(c).filter(([, v]) => v)) as AiChoice;
    if (Object.keys(clean).length) window.localStorage.setItem(KEY, JSON.stringify(clean));
    else window.localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: the choice simply does not stick */
  }
  window.dispatchEvent(new Event(AI_EVENT));
}

/** True when anything differs from the server's defaults. */
export function hasChoice(c: AiChoice = loadAiChoice()): boolean {
  return Boolean(c.model || c.modelEffort || c.checker || c.checkerEffort);
}

/** Headers for an API call. Nothing at all when nothing was chosen. */
export function aiHeaders(c: AiChoice = loadAiChoice()): Record<string, string> {
  if (!hasChoice(c)) return {};
  const h: Record<string, string> = {};
  if (c.passcode) h["X-Aiventra-Passcode"] = c.passcode;
  if (c.model) h["X-Aiventra-Model"] = c.model;
  if (c.modelEffort) h["X-Aiventra-Model-Effort"] = c.modelEffort;
  if (c.checker) h["X-Aiventra-Checker"] = c.checker;
  if (c.checkerEffort) h["X-Aiventra-Checker-Effort"] = c.checkerEffort;
  return h;
}

/** "Opus 5.5 · High": the badge on the interview screen. */
export function badgeFor(c: AiChoice = loadAiChoice()): string | null {
  if (!hasChoice(c)) return null;
  if (!c.model && !c.modelEffort) return "Custom checker";
  return [c.model ? SHORT[c.model] : "Default", c.modelEffort ? EFFORT_LABEL[c.modelEffort] : null]
    .filter(Boolean).join(" · ");
}

/** The full choice in words, for the badge's tooltip. */
export function describeChoice(c: AiChoice = loadAiChoice()): string | null {
  if (!hasChoice(c)) return null;
  const main = [c.model ? SHORT[c.model] : "Default model",
                c.modelEffort ? EFFORT_LABEL[c.modelEffort] : null].filter(Boolean).join(" · ");
  const check = c.checker || c.checkerEffort
    ? ` (checker: ${[c.checker ? SHORT[c.checker] : "default",
                    c.checkerEffort ? EFFORT_LABEL[c.checkerEffort] : null].filter(Boolean).join(" · ")})`
    : "";
  return main + check;
}
