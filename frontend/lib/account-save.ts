import { ApiError, loadSession, loadPublicationSession, memoryApi, savePublicationSession, saveSession, type SessionState } from "./api";
import { currentSession } from "./supabase";
import { workspaceScope, workspaceStorage } from "./workspace-storage";

export type SaveStatus = "saving" | "saved" | "failed" | "unknown";
const pending = new Map<string, Promise<string>>();
const statuses = new Map<string, SaveStatus>();
export const SAVE_EVENT = "aiventra:report-save";
const key = (id: string) => `${workspaceScope()}:${id}`;

export function reportSaveStatus(id: string): SaveStatus {
  const known = statuses.get(key(id));
  if (known) return known;
  try {
    const saved = workspaceStorage.getItem(`aiventra:save-status:${id}`);
    if (saved === "saved" || saved === "failed") return saved;
    const session = loadSession();
    if (session.savedReportId === id && session.startupId) return "saved";
  } catch {}
  return "unknown";
}

function mark(id: string, scope: string, status: SaveStatus) {
  statuses.set(`${scope}:${id}`, status);
  if (workspaceScope() !== scope) return;
  try { workspaceStorage.setItem(`aiventra:save-status:${id}`, status); } catch {}
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SAVE_EVENT));
}

/** Coordinate automatic saving and publication in the current browser tab. */
export async function saveAssessmentToAccount(id: string, snapshot?: Partial<SessionState>): Promise<string> {
  const scope = workspaceScope();
  const flightKey = key(id);
  const running = pending.get(flightKey);
  if (running) return running;
  const current = loadSession();
  const active = current.report?.id === id || current.quick?.id === id;
  const s = snapshot ?? (active ? current : loadPublicationSession(id));
  if (s.savedReportId === id && s.startupId) { mark(id, scope, "saved"); return s.startupId; }
  const job = (async () => {
    mark(id, scope, "saving");
    try {
      const account = await currentSession();
      if (!account || workspaceScope() !== scope) throw new Error("Sign in to the original account to save this report.");
      // Check the owner-only location before retrying an ambiguous save, or
      // when opening a report recovered from another device.
      if (!snapshot) {
        try {
          const existing = await memoryApi.reportLocation(id);
          if (workspaceScope() !== scope) throw new Error("Your account changed while saving.");
          if (existing.startupId && existing.reportId) {
            mark(id, scope, "saved");
            return existing.startupId;
          }
        } catch (e) {
          if (!(e instanceof ApiError && e.status === 404)) throw e;
        }
      }
      if (!s.profile || (s.report?.id !== id && s.quick?.id !== id)) throw new Error("This report’s interview details are not available in this browser. You can manage previously saved reports from your investor profile.");
      const quick = s.quick?.id === id ? s.quick : undefined;
      const report = s.report?.id === id ? s.report : undefined;
      const saved = await memoryApi.saveRun({
        profile: s.profile!, checklist: s.checklist ?? [], depth: quick ? "quick" : "full",
        archetype: s.archetype, report, quick, startupId: s.startupId,
        questionsAsked: s.transcript?.length ?? 0, finishedEarly: Boolean(s.finishedEarly),
      });
      if (!saved?.startupId || !saved?.reportId) throw new Error("The server did not confirm that the report was saved.");
      if (workspaceScope() !== scope) throw new Error("Your account changed while saving.");
      const update = { startupId: saved.startupId, savedReportId: id };
      const now = loadSession();
      try {
        if (now.report?.id === id || now.quick?.id === id) saveSession(update);
        else savePublicationSession(id, { ...s, ...update });
      } catch { /* The server has confirmed the save even if local storage is full. */ }
      mark(id, scope, "saved");
      return saved.startupId;
    } catch (e) {
      mark(id, scope, "failed");
      throw e;
    }
  })();
  pending.set(flightKey, job);
  try { return await job; } finally { pending.delete(flightKey); }
}
