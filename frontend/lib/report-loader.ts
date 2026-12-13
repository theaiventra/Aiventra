import { loadReport, loadSession, memoryApi } from "./api";
import { FULL_REPORT } from "./report-mock";
import type { FullReport } from "./report-types";
import { authEnabled, currentSession } from "./supabase";
import { workspaceScope } from "./workspace-storage";

export function isFullReport(value: unknown, id: string): value is FullReport {
  if (!value || typeof value !== "object") return false;
  const r = value as FullReport;
  return r.id === id && !!r.profile && Array.isArray(r.scores) && r.scores.length > 0 &&
    Number.isFinite(r.overall) && r.scores.every(s => s && typeof s.reason === "string" && Number.isFinite(s.score));
}

export async function resolveFullReport(id: string): Promise<FullReport | null> {
  if (id === FULL_REPORT.id) return FULL_REPORT;
  const scope = workspaceScope();
  const session = loadSession().report;
  if (isFullReport(session, id)) return session;
  const saved = loadReport(id);
  if (isFullReport(saved, id)) return saved;
  if (!authEnabled || !await currentSession() || workspaceScope() !== scope) return null;
  const remote = await memoryApi.report(id);
  return workspaceScope() === scope && isFullReport(remote, id) ? remote : null;
}
