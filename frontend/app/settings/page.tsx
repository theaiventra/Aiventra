"use client";
import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Button, Divider, Eyebrow, Input, Select, cn } from "@/components/ui";

function Row({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="grid gap-4 py-6 sm:grid-cols-[240px_1fr]">
      <div>
        <h3 className="text-h3 text-stone-900 dark:text-stone-100">{title}</h3>
        <p className="mt-1 text-sm text-stone-500 dark:text-stone-500">{body}</p>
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
        on ? "bg-stone-900 dark:bg-stone-100" : "bg-stone-300 dark:bg-stone-700"
      )}
    >
      <span className={cn(
        "absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform dark:bg-stone-900",
        on ? "translate-x-[18px]" : "translate-x-0.5"
      )} />
    </button>
  );
}

export default function Settings() {
  const [voice, setVoice] = useState(true);
  const [autoSend, setAutoSend] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <AppShell>
      <h1 className="text-h1 font-medium text-stone-900 dark:text-stone-50">Settings</h1>
      <p className="mt-1.5 text-sm text-stone-600 dark:text-stone-400">Account, interview behaviour and your data.</p>

      <div className="mt-10">
        <Eyebrow>Account</Eyebrow>
        <Divider className="mt-3" />
        <div className="divide-y divide-stone-200 dark:divide-stone-800">
          <Row title="Email" body="Used to sign in and to send your reports.">
            <Input defaultValue="nehaiitd@gmail.com" type="email" />
          </Row>
          <Row title="Display name" body="Shown on reports you share.">
            <Input defaultValue="Ojus Gupta" />
          </Row>
        </div>
      </div>

      <div className="mt-12">
        <Eyebrow>Interview</Eyebrow>
        <Divider className="mt-3" />
        <div className="divide-y divide-stone-200 dark:divide-stone-800">
          <Row title="Default interviewer" body="Sets tone and how hard it pushes.">
            <Select defaultValue="seed_vc">
              <option value="seed_vc">Seed VC — blunt, wants numbers</option>
              <option value="incubator_panel">Incubator panel — rigorous but constructive</option>
              <option value="angel">Angel — warm, founder-focused</option>
            </Select>
          </Row>
          <Row title="Voice mode" body="Questions read aloud, answers spoken. Chrome and Edge only.">
            <div className="flex items-center gap-3">
              <Toggle on={voice} onChange={setVoice} label="Voice mode" />
              <span className="text-sm text-stone-600 dark:text-stone-400">{voice ? "On" : "Off"}</span>
            </div>
          </Row>
          <Row title="Auto-send after speaking" body="Sends three seconds after you stop, unless you cancel.">
            <div className="flex items-center gap-3">
              <Toggle on={autoSend} onChange={setAutoSend} label="Auto-send" />
              <span className="text-sm text-stone-600 dark:text-stone-400">{autoSend ? "On" : "Off"}</span>
            </div>
          </Row>
        </div>
      </div>

      <div className="mt-12">
        <Eyebrow>Data</Eyebrow>
        <Divider className="mt-3" />
        <div className="divide-y divide-stone-200 dark:divide-stone-800">
          <Row title="Where your answers go" body="Interview text is sent to the configured model provider to generate questions and analysis. Nothing is stored on our servers.">
            <p className="rounded-lg border border-stone-200 p-3 text-sm text-stone-600 dark:border-stone-800 dark:text-stone-400">
              On a free model tier, providers may use submitted content to improve their products.
              Move to a paid tier before entering anything confidential.
            </p>
          </Row>
          <Row title="Export" body="Download everything this browser has stored.">
            <Button variant="secondary">Download my data</Button>
          </Row>
          <Row title="Delete everything" body="Removes all local reports and transcripts. Cannot be undone.">
            {confirmDelete ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="danger" onClick={() => { try { localStorage.clear(); } catch {} location.href = "/"; }}>
                  Yes, delete everything
                </Button>
                <Button variant="ghost" onClick={() => setConfirmDelete(false)}>Cancel</Button>
              </div>
            ) : (
              <Button variant="secondary" onClick={() => setConfirmDelete(true)}>Delete all data</Button>
            )}
          </Row>
        </div>
      </div>
    </AppShell>
  );
}
