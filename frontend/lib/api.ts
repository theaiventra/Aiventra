/**
 * The only module that talks to the network.
 *
 * request() reads text() before JSON.parse, so a 500 from the backend surfaces
 * as a readable error instead of an opaque parse crash in the browser.
 */
import type {
  AreaState, Message, HistoryEntry, OpenCommitment, StartupProfile, Turn,
} from "./types";
import type { Depth, FullReport as Report, QuickReport } from "./report-types";
import { ANALYSIS_STAGES } from "./mock-data";
import { accessToken, authEnabled } from "./supabase";
import { aiHeaders, type ModelInfo } from "./ai";
import { workspaceStorage } from "./workspace-storage";
import type { InterviewArchetype } from "./interview-preferences";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

/** Signed-in callers carry their Supabase token; the backend verifies it and
    passes it to the database so Row Level Security does the enforcing. */
async function authHeaders(): Promise<Record<string, string>> {
  if (!authEnabled) return {};
  try {
    const token = await accessToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

export async function request<T>(path: string, body: unknown,
                                 method: "POST" | "PATCH" = "POST"): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      // aiHeaders: the model chosen in Settings → AI model, if any.
      headers: { "Content-Type": "application/json", ...(await authHeaders()), ...aiHeaders() },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, `Cannot reach the API at ${BASE}. Is the backend running?`);
  }
  const text = await res.text();
  if (!res.ok) {
    let detail = text.slice(0, 400);
    try {
      const parsed = JSON.parse(text);
      if (parsed?.detail) detail = String(parsed.detail);
    } catch {
      /* keep the raw text */
    }
    throw new ApiError(res.status, detail);
  }
  return JSON.parse(text) as T;
}

export type PitchPhase = "opening" | "grilling" | "closing" | "done";

export interface PitchTurn {
  reply: Message;
  phase: PitchPhase;
  asked: number;
  done: boolean;
  targetArea: string;
}

export interface PitchMoment { quote: string; issue: string }

export interface PitchDebrief {
  survived: boolean;
  score: number;
  verdict: string;
  handledWell: string[];
  struggledWith: string[];
  moments: PitchMoment[];
  nextTime: string[];
}

export interface StartResult {
  reply: Message;
  checklist: AreaState[];
  /** Plain-English note of what the interview remembers. Empty first time. */
  remembered?: string;
  sessionCount?: number;
  /** What they said they would do last time. */
  openCommitments?: OpenCommitment[];
}
export interface TurnResult {
  reply: Message;
  checklist: AreaState[];
  done: boolean;
  turnNumber: number;
  /** True once every area has enough for a report. The interview carries on
      asking for specifics, but the founder may stop here and get a full report. */
  canFinish?: boolean;
}

export const api = {
  /** startupId makes this a returning founder: the interview opens from what it
      already knows rather than from a blank sheet. */
  startInterview(profile: StartupProfile, depth: Depth = "full", archetype = "seed_vc",
                 startupId?: string) {
    return request<StartResult>("/api/interview/start",
                                { profile, archetype, depth, startupId });
  },

  submitAnswer(args: {
    profile: StartupProfile;
    archetype?: string;
    depth?: Depth;
    checklist: AreaState[];
    transcript: Turn[];
    answer: string;
    /** Consecutive requests to explain this question, so the backend can stop
        explaining and reword instead. */
    helpCount?: number;
    /** True when the answer is only tapped options, nothing typed. After one
        follow-up the backend moves on rather than asking a third time. */
    tapped?: boolean;
    /** The memory briefing, carried by the client because the server is stateless. */
    remembered?: string;
  }) {
    return request<TurnResult>("/api/interview/turn", {
      archetype: "seed_vc",
      depth: "full",
      ...args,
    });
  },

  buildReport(profile: StartupProfile, transcript: Turn[], checklist: AreaState[]) {
    return request<Report>("/api/report", { profile, transcript, checklist });
  },

  buildQuickReport(profile: StartupProfile, transcript: Turn[]) {
    return request<QuickReport>("/api/report/quick", { profile, transcript });
  },

  reportPdf(report: Report) {
    return fetch(`${BASE}/api/report/pdf`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(report),
    });
  },

  investorChallenge(profile: StartupProfile, report: Report, history: Message[]) {
    return request<{ reply: Message }>("/api/investor", { profile, report, history });
  },

  pitchTurn(args: {
    profile: StartupProfile; report: Report; history: Message[];
    phase: PitchPhase; asked: number;
  }) {
    return request<PitchTurn>("/api/pitch/turn", args);
  },

  pitchDebrief(profile: StartupProfile, report: Report, history: Message[]) {
    return request<PitchDebrief>("/api/pitch/debrief", { profile, report, history });
  },

  async getAnalysisStages() {
    return ANALYSIS_STAGES;
  },

  /** Local-only until Stage 1 adds accounts. Reads what this browser has saved.
   *
   * This used to fall back to the demo list when nothing was saved, which meant a
   * first-time user was shown invented analyses they could click into. An empty
   * dashboard is the truth, and the empty state is more useful than fake rows. */
  async getHistory(): Promise<HistoryEntry[]> {
    if (typeof window === "undefined") return [];
    try {
      const raw = workspaceStorage.getItem("aiventra:history");
      return raw ? (JSON.parse(raw) as HistoryEntry[]) : [];
    } catch {
      return [];
    }
  },
};

/** Remove one saved analysis and its report. */
export function deleteAnalysis(id: string) {
  if (typeof window === "undefined") return;
  try {
    const raw = workspaceStorage.getItem("aiventra:history");
    const list: HistoryEntry[] = raw ? JSON.parse(raw) : [];
    workspaceStorage.setItem(
      "aiventra:history", JSON.stringify(list.filter((h) => h.id !== id))
    );
    workspaceStorage.removeItem(`aiventra:report:${id}`);
    workspaceStorage.removeItem(`aiventra:quick:${id}`);
    workspaceStorage.removeItem(`aiventra:publish:${id}`);
    const session = loadSession();
    if (session.report?.id === id || session.quick?.id === id) {
      saveSession({ report: session.report?.id === id ? undefined : session.report,
                    quick: session.quick?.id === id ? undefined : session.quick,
                    savedReportId: session.savedReportId === id ? undefined : session.savedReportId });
    }
  } catch {
    /* nothing to do — history is a convenience, not a requirement */
  }
}

/** An interview that was started and never finished, if there is one. */
export function unfinished(): { name: string; answered: number; depth: Depth } | null {
  if (typeof window === "undefined") return null;
  try {
    const s = loadSession();
    if (!s.profile || s.report || s.quick) return null;
    const answered = (s.transcript ?? []).filter((t) => t.answer).length;
    if (!answered) return null;
    return { name: s.profile.name, answered, depth: s.depth ?? "full" };
  } catch {
    return null;
  }
}

/** Session handoff between screens. Stage 1 replaces this with the database. */
const KEY = "aiventra:session";

export interface SessionState {
  profile: StartupProfile;
  depth: Depth;
  transcript: Turn[];
  checklist: AreaState[];
  report?: Report;
  quick?: QuickReport;
  /** Set once a run has been saved, so later runs update the same startup
      rather than creating a new one each time. */
  startupId?: string;
  /** The id of the full report last saved to the account, so the report
      page knows whether it still has to save it before publishing. */
  savedReportId?: string;
  finishedEarly?: boolean;
  archetype?: InterviewArchetype;
  voiceFirst?: boolean;
  interviewState?: { messages: Message[]; helpCount: number; canFinish: boolean; done: boolean; briefing: string; remembered: string; openCommitments: OpenCommitment[] };
}

export function saveSession(s: Partial<SessionState>) {
  if (typeof window === "undefined") return;
  const cur = loadSession();
  workspaceStorage.setItem(KEY, JSON.stringify({ ...cur, ...s }));
}

export function loadSession(): Partial<SessionState> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(workspaceStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
}

export function recordHistory(report: Report | QuickReport, kind: Depth = "full") {
  if (typeof window === "undefined") return;
  try {
    const raw = workspaceStorage.getItem("aiventra:history");
    const list: HistoryEntry[] = raw ? JSON.parse(raw) : [];
    list.unshift({
      id: report.id,
      name: report.profile.name,
      date: report.createdAt,
      overall: report.overall,
      stage: report.profile.stage,
      kind,
    });
    workspaceStorage.setItem("aiventra:history", JSON.stringify(list.slice(0, 20)));
    workspaceStorage.setItem(`aiventra:report:${report.id}`, JSON.stringify(report));
  } catch {
    /* storage full or disabled — history is a convenience, not a requirement */
  }
}

export function loadPublicationSession(id: string): Partial<SessionState> {
  try {
    const raw = workspaceStorage.getItem(`aiventra:publish:${id}`);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}

export function savePublicationSession(id: string, s: Partial<SessionState>) {
  workspaceStorage.setItem(`aiventra:publish:${id}`, JSON.stringify(s));
}

export function loadReport(id: string): Report | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = workspaceStorage.getItem(`aiventra:report:${id}`);
    return raw ? (JSON.parse(raw) as Report) : null;
  } catch {
    return null;
  }
}


/* ---------------------------------------------------------------- memory */

export async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { headers: await authHeaders() });
  const text = await res.text();
  if (!res.ok) {
    let detail = text.slice(0, 400);
    try { const p = JSON.parse(text); if (p?.detail) detail = String(p.detail); } catch { /* raw */ }
    throw new ApiError(res.status, detail);
  }
  return JSON.parse(text) as T;
}

export interface SavedStartup {
  id: string;
  name: string;
  preparing_for: string | null;
  deadline_on: string | null;
  updated_at: string;
}

export interface Memory {
  versions: Record<string, unknown>[];
  sessions: Record<string, unknown>[];
  reports: { id: string; kind: Depth; overall: number; headline: string; created_at: string }[];
  scores: { category: string; score: number; band: string | null; created_at: string }[];
  openCommitments: { id: string; text: string; status: string }[];
  customerEvidence: Record<string, unknown>[];
  lastKnownFacts: { area: string; fact: string | null; is_unknown: boolean }[];
  sessionCount: number;
  unknownCount: number;
  pivots: Record<string, unknown>[];
}

export const memoryApi = {
  me: () => getJson<{ userId: string; email: string; storage: boolean }>("/api/me"),
  startups: () => getJson<{ startups: SavedStartup[] }>("/api/startups"),
  recall: (startupId: string) => getJson<Memory>(`/api/memory/${startupId}`),
  report: (id: string) => getJson<Report | QuickReport>(`/api/reports/${encodeURIComponent(id)}`),
  reportLocation: (id: string) => getJson<{reportId: string; startupId: string}>(`/api/reports/${encodeURIComponent(id)}/location`),

  /** One call at the end of a run. A half-written run is worse than none. */
  saveRun: (body: {
    profile: StartupProfile;
    checklist: AreaState[];
    depth: Depth;
    archetype?: InterviewArchetype;
    report?: Report;
    quick?: QuickReport;
    startupId?: string;
    questionsAsked?: number;
    finishedEarly?: boolean;
    trigger?: string;
    preparingFor?: string;
    deadlineOn?: string;
  }) => request<{ startupId: string; sessionId: string | null; reportId: string | null; versionNo: number | null }>(
    "/api/memory/save", body),

  setCommitment: (id: string, status: "open" | "done" | "abandoned") =>
    request<unknown>(`/api/commitments/${id}`, { status }, "PATCH"),

  addEvidence: (body: {
    startupId: string;
    method?: "conversation" | "survey" | "observation" | "other";
    who?: string;
    count?: number;
    whatTheyLearned?: string;
    surprisedThem?: string;
    collectedAt?: string;
  }) => request<unknown>("/api/evidence", body),
};

/* ---------------------------------------------------------------- AI model */

/** What Settings → AI model can offer, and whether this passcode unlocks it. */
export async function getModelInfo(passcode = ""): Promise<ModelInfo> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/api/models`, {
      headers: passcode ? { "X-Aiventra-Passcode": passcode } : {},
    });
  } catch {
    throw new ApiError(0, `Cannot reach the API at ${BASE}. Is the backend running?`);
  }
  if (!res.ok) throw new ApiError(res.status, (await res.text()).slice(0, 200));
  return (await res.json()) as ModelInfo;
}
