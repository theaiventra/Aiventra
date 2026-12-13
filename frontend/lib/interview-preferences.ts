import { workspaceStorage } from "./workspace-storage";

export type InterviewArchetype = "seed_vc" | "incubator_panel" | "angel";
export type InterviewPreferences = { archetype: InterviewArchetype; voiceFirst: boolean };
export const DEFAULT_INTERVIEW_PREFERENCES: InterviewPreferences = { archetype: "seed_vc", voiceFirst: true };
const KEY = "aiventra:interview-preferences";

export function loadInterviewPreferences(): InterviewPreferences {
  try {
    const saved = JSON.parse(workspaceStorage.getItem(KEY) || "{}");
    const archetype = saved?.archetype;
    return {
      archetype: archetype === "angel" || archetype === "incubator_panel" ? archetype : "seed_vc",
      voiceFirst: typeof saved?.voiceFirst === "boolean" ? saved.voiceFirst : true,
    };
  } catch { return { ...DEFAULT_INTERVIEW_PREFERENCES }; }
}

export function saveInterviewPreferences(value: InterviewPreferences): void {
  workspaceStorage.setItem(KEY, JSON.stringify(value));
}
