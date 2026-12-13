"use client";
import { clearWorkspace, exportWorkspace } from "@/lib/workspace-storage";
import { DEFAULT_INTERVIEW_PREFERENCES, loadInterviewPreferences, saveInterviewPreferences, type InterviewPreferences, type InterviewArchetype } from "@/lib/interview-preferences";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { LogOut } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AiModelSettings } from "@/components/AiModelSettings";
import { Button, Divider, Label, Select, Skeleton, cn } from "@/components/ui";
import { authEnabled, signOut, supabase } from "@/lib/supabase";

function Row({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="grid gap-4 py-6 sm:grid-cols-[240px_1fr]">
      <div>
        <h3 className="text-h3 text-ink-900 dark:text-ink-100">{title}</h3>
        <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">{body}</p>
      </div>
      <div className="max-w-md">{children}</div>
    </div>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch" aria-checked={on} aria-label={label}
      onClick={() => onChange(!on)}
      className={cn(
        "relative h-5 w-9 rounded-full transition-colors",
        on ? "bg-ink-900 dark:bg-ink-100" : "bg-ink-300 dark:bg-ink-700"
      )}
    >
      <span className={cn(
        "absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform dark:bg-ink-900",
        on ? "translate-x-[18px]" : "translate-x-0.5"
      )} />
    </button>
  );
}

/** Whoever is signed in on this browser, read from their own session.
    Nothing here is typed in: a fixed name or address would show to every visitor.
    Hidden entirely when accounts are not set up on this deployment. */
function AccountSection() {
  const router = useRouter();
  const [who, setWho] = useState<{ ready: boolean; email: string | null; name: string }>(
    { ready: false, email: null, name: "" });

  useEffect(() => {
    const sb = supabase();
    if (!sb) return;
    const read = (s: Session | null) => {
      const meta = (s?.user.user_metadata ?? {}) as Record<string, unknown>;
      setWho({ ready: true, email: s?.user.email ?? null,
               name: String(meta.full_name ?? meta.name ?? "") });
    };
    sb.auth.getSession().then(({ data }) => read(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => read(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!authEnabled) return null;

  async function leave() {
    await signOut();
    router.push("/");
  }

  return (
    <div className="mt-10">
      <Label>Account</Label>
      <Divider className="mt-3" />
      <div className="divide-y divide-ink-200 dark:divide-ink-800">
        {!who.ready ? (
          <div className="py-6"><Skeleton className="h-10 w-full max-w-md" /></div>
        ) : who.email ? (
          <Row title="Signed in as" body="Your reports and interview history are saved to this account.">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                {who.name && <p className="truncate text-sm font-medium text-ink-950 dark:text-ink-50">{who.name}</p>}
                <p className="truncate text-sm text-ink-600 dark:text-ink-400">{who.email}</p>
              </div>
              <Button variant="secondary" size="sm" icon={<LogOut size={13} />} onClick={() => void leave()}>
                Sign out
              </Button>
            </div>
          </Row>
        ) : (
          <Row title="Not signed in" body="Sign in to save your reports and pick up where you left off.">
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/login"
                className="inline-flex h-10 items-center rounded-full bg-ink-950 px-5 text-sm font-medium text-ink-50 hover:bg-ink-800 dark:bg-ink-50 dark:text-ink-950 dark:hover:bg-white">
                Sign in
              </Link>
              <Link href="/signup"
                className="inline-flex h-10 items-center rounded-full px-5 text-sm font-medium text-ink-600 hover:bg-ink-950/5 hover:text-ink-950 dark:text-ink-400 dark:hover:bg-white/5 dark:hover:text-ink-50">
                Create account
              </Link>
            </div>
          </Row>
        )}
      </div>
    </div>
  );
}

export default function Settings() {
  const [preferences, setPreferences] = useState(DEFAULT_INTERVIEW_PREFERENCES);
  const [preferenceError, setPreferenceError] = useState("");
  useEffect(() => { setPreferences(loadInterviewPreferences()); }, []);
  function updatePreferences(patch: Partial<InterviewPreferences>) {
    const next = { ...preferences, ...patch };
    try { saveInterviewPreferences(next); setPreferences(next); setPreferenceError(""); }
    catch { setPreferenceError("Could not save these preferences in this browser. Please retry."); }
  }
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <AppShell>
      <h1 className="text-h1 font-medium text-ink-900 dark:text-ink-50">Settings</h1>
      <p className="mt-1.5 text-sm text-ink-600 dark:text-ink-400">Account, interview behaviour and your data.</p>

      <AccountSection />

      <div className="mt-12">
        <Label>Interview</Label>
        <Divider className="mt-3" />
        <div className="divide-y divide-ink-200 dark:divide-ink-800">
          <Row title="Default interviewer" body="Sets the interviewer style for your next new interview.">
            <Select aria-label="Default interviewer" value={preferences.archetype} onChange={e => updatePreferences({ archetype: e.target.value as InterviewArchetype })}>
              <option value="seed_vc">Seed VC — blunt, wants numbers</option>
              <option value="incubator_panel">Incubator panel — rigorous but constructive</option>
              <option value="angel">Angel — warm, founder-focused</option>
            </Select>
          </Row>
          <Row title="Prefer voice mode" body="Offer spoken answers first in new interviews when supported. You can still switch to typing, and the microphone only starts after your permission.">
            <div className="flex items-center gap-3">
              <Toggle on={preferences.voiceFirst} onChange={v => updatePreferences({ voiceFirst: v })} label="Prefer voice mode" />
              <span className="text-sm text-ink-600 dark:text-ink-400">{preferences.voiceFirst ? "On" : "Off"}</span>
            </div>
          </Row>
          <Row title="Review spoken answers" body="Your spoken answer stays in the answer box until you explicitly send it, so recognition mistakes can be corrected." />
          {preferenceError && <p role="alert" className="py-3 text-sm text-rose-700 dark:text-rose-400">{preferenceError}</p>}
        </div>
      </div>

      <div className="mt-12">
        <AiModelSettings />
      </div>

      <div className="mt-12">
        <Label>Data</Label>
        <Divider className="mt-3" />
        <div className="divide-y divide-ink-200 dark:divide-ink-800">
          <Row title="Where your answers go" body="Interview text is sent to configured model providers. Local reports and transcripts are stored in this browser; signed-in runs may save reports and extracted facts to your account.">
            <p className="rounded-lg border border-ink-200 p-3 text-sm text-ink-600 dark:border-ink-800 dark:text-ink-400">
              On a free model tier, providers may use submitted content to improve their products.
              Move to a paid tier before entering anything confidential.
            </p>
          </Row>
          <Row title="Export" body="Download analyses and interview data stored in this workspace on this browser.">
            <Button variant="secondary" onClick={() => {
              try {
                const blob = new Blob([JSON.stringify(exportWorkspace(), null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const anchor = document.createElement("a");
                anchor.href = url; anchor.download = "aiventra-workspace.json"; anchor.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              } catch { window.alert("Could not export local data."); }
            }}>Download my data</Button>
          </Row>
          <Row title="Delete local workspace data" body="Removes this workspace’s browser reports and transcripts, not saved cloud reports or other accounts. Cannot be undone.">
            {confirmDelete ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="danger" onClick={() => { try { clearWorkspace(); location.href = "/"; } catch { window.alert("Could not clear local workspace data."); } }}>
                  Yes, delete local data
                </Button>
                <Button variant="ghost" onClick={() => setConfirmDelete(false)}>Cancel</Button>
              </div>
            ) : (
              <Button variant="secondary" onClick={() => setConfirmDelete(true)}>Delete local data</Button>
            )}
          </Row>
        </div>
      </div>
    </AppShell>
  );
}
