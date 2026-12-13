/**
 * Browser cache isolation, not an authentication mechanism. Supabase and the
 * backend remain the authority for cloud data. Legacy unscoped data is kept
 * separate until the user explicitly imports it; never assign an old browser
 * cache to a different account automatically.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const enabled = Boolean(url && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
const prefix = "aiventra:workspace:";
const legacy = (key: string) => /^aiventra:(session|history|(?:report|quick):.+)$/.test(key);

export function authStorageKey(): string {
  try { return `sb-${new URL(url).hostname.split(".")[0]}-auth-token`; }
  catch { return "aiventra:disabled-auth"; }
}

export function workspaceScope(): string {
  if (!enabled || typeof window === "undefined") return "guest";
  try {
    const cached = JSON.parse(localStorage.getItem(authStorageKey()) || "null");
    const id = cached?.user?.id;
    return typeof id === "string" && id && cached?.access_token
      ? `account:${encodeURIComponent(id)}` : "guest";
  } catch { return "guest"; }
}

function scoped(key: string, scope = workspaceScope()) {
  return prefix + scope + ":" + key;
}

export const workspaceStorage = {
  getItem(key: string): string | null {
    const value = localStorage.getItem(scoped(key));
    // Deployments with no account support can safely retain their guest cache.
    return value ?? (!enabled && legacy(key) ? localStorage.getItem(key) : null);
  },
  setItem(key: string, value: string) { localStorage.setItem(scoped(key), value); },
  removeItem(key: string) {
    localStorage.removeItem(scoped(key));
    if (!enabled && legacy(key)) localStorage.removeItem(key);
  },
};

function keys(): string[] {
  return Array.from({length: localStorage.length}, (_, i) => localStorage.key(i) || "");
}

export function hasLegacyWorkspace(): boolean {
  try { return enabled && keys().some(legacy); } catch { return false; }
}

function mergeHistory(here: string, old: string): string {
  try {
    const current = JSON.parse(here);
    const previous = JSON.parse(old);
    if (!Array.isArray(current) || !Array.isArray(previous)) return here;
    const seen = new Set(current.map(h => h?.id));
    return JSON.stringify([...current, ...previous.filter(h => h && !seen.has(h.id))]);
  } catch { return here; }
}

/** Merge old browser data into this workspace. A founder who started something
 * new before importing must still get their old analyses back, so data already
 * here is never a reason to refuse. Nothing here is replaced, and the old copy
 * is removed only after every write has succeeded. */
export function importLegacyWorkspace(): boolean {
  try {
    const oldKeys = keys().filter(legacy);
    for (const key of oldKeys) {
      const raw = localStorage.getItem(key);
      if (raw === null) continue;
      const here = localStorage.getItem(scoped(key));
      if (here === null) workspaceStorage.setItem(key, raw);
      else if (key === "aiventra:history") workspaceStorage.setItem(key, mergeHistory(here, raw));
      // The interview in progress here stays. The old one is kept beside it
      // (and in "Download my data") rather than thrown away.
      else if (key === "aiventra:session" && here !== raw) workspaceStorage.setItem("aiventra:session:before-import", raw);
      // A report with the same id is the same report: keep the one here.
    }
    for (const key of oldKeys) localStorage.removeItem(key);
    return true;
  } catch { return false; }
}

/** Transfer just the report the guest explicitly chose to publish after sign-in.
 * No other guest analyses or the account's active interview are touched. */
export function claimGuestPublication(id: string): void {
  const scope = workspaceScope();
  if (scope === "guest") return;
  try {
    const raw = localStorage.getItem(scoped("aiventra:session", "guest"));
    const guest = JSON.parse(raw || "null");
    if (guest?.report?.id !== id || !guest.profile) return;
    const reportKey = `aiventra:report:${id}`;
    // Do not replace an existing account report with a browser copy.
    if (!workspaceStorage.getItem(reportKey)) {
      workspaceStorage.setItem(reportKey, JSON.stringify(guest.report));
      workspaceStorage.setItem(`aiventra:publish:${id}`, JSON.stringify({
        ...guest, startupId: undefined, savedReportId: undefined,
      }));
      const history = JSON.parse(workspaceStorage.getItem("aiventra:history") || "[]");
      const guestHistory = JSON.parse(localStorage.getItem(scoped("aiventra:history", "guest")) || "[]");
      const entry = Array.isArray(guestHistory) ? guestHistory.find(h => h.id === id) : undefined;
      if (entry && Array.isArray(history) && !history.some(h => h.id === id)) {
        workspaceStorage.setItem("aiventra:history", JSON.stringify([entry, ...history].slice(0, 20)));
      }
    }
  } catch { /* Keep the original guest copy intact if storage is unavailable. */ }
}

export function exportWorkspace(): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const base = prefix + workspaceScope() + ":";
  for (const key of keys()) {
    if (!key.startsWith(base) && !(!enabled && legacy(key))) continue;
    const raw = localStorage.getItem(key);
    if (raw === null) continue;
    const name = key.startsWith(base) ? key.slice(base.length) : key;
    try { result[name] = JSON.parse(raw); } catch { result[name] = raw; }
  }
  return result;
}

export function clearWorkspace(): void {
  const base = prefix + workspaceScope() + ":";
  for (const key of keys()) {
    if (key.startsWith(base) || (!enabled && legacy(key))) localStorage.removeItem(key);
  }
}
