"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import {
  Button, Divider, ErrorState, Label, Input, Select, Skeleton, cn,
} from "@/components/ui";
import { getModelInfo } from "@/lib/api";
import {
  EFFORT_LABEL, EFFORT_NOTE, hasChoice, loadAiChoice, saveAiChoice,
  type AiChoice, type Effort, type ModelInfo, type ModelKey, type ModelOption,
} from "@/lib/ai";

function Row({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="grid gap-4 py-6 sm:grid-cols-[240px_1fr]">
      <div>
        <h3 className="text-h3 text-ink-900 dark:text-ink-100">{title}</h3>
        <p className="mt-1 text-sm text-ink-500 dark:text-ink-500">{body}</p>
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

/** One role's model and effort. Empty means the server's default. */
function ModelPicker({
  name, options, efforts, model, effort, defaultModel, defaultEffort, onModel, onEffort,
}: {
  name: string;
  options: ModelOption[];
  efforts: Effort[];
  model?: ModelKey;
  effort?: Effort;
  defaultModel: string;
  defaultEffort: string;
  onModel: (m?: ModelKey) => void;
  onEffort: (e?: Effort) => void;
}) {
  const note = options.find((o) => o.key === model)?.note;
  const levels: (Effort | undefined)[] = [undefined, ...efforts];
  return (
    <div className="space-y-4">
      <div>
        <Select aria-label={`${name} model`} value={model ?? ""}
          onChange={(e) => onModel((e.target.value || undefined) as ModelKey | undefined)}>
          <option value="">Server default ({defaultModel})</option>
          {options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
        </Select>
        {note && <p className="mt-1.5 text-xs text-ink-500">{note}</p>}
      </div>
      <div>
        <p className="label mb-2">Thinking effort</p>
        <div role="radiogroup" aria-label={`${name} thinking effort`}
          className="grid grid-cols-6 gap-0.5 rounded-full border border-ink-300 p-0.5 dark:border-ink-700">
          {levels.map((lv) => {
            const on = effort === lv;
            return (
              <button key={lv ?? "default"} type="button" role="radio" aria-checked={on}
                onClick={() => onEffort(lv)}
                className={cn(
                  "h-7 rounded-full text-xs font-medium transition-colors duration-150",
                  on ? "bg-ink-950 text-ink-50 dark:bg-ink-50 dark:text-ink-950"
                     : "text-ink-600 hover:bg-ink-950/5 hover:text-ink-950 dark:text-ink-400 dark:hover:bg-white/5 dark:hover:text-ink-50"
                )}>
                {lv ? EFFORT_LABEL[lv] : "Default"}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-xs text-ink-500">
          {effort ? EFFORT_NOTE[effort]
            : `Server default: ${EFFORT_LABEL[defaultEffort as Effort] ?? defaultEffort}.`}
        </p>
      </div>
    </div>
  );
}

/** Which Claude model runs the interview, and how hard it thinks.
    The choice lives in this browser and goes with every request; the server's
    passcode decides whether it is honoured. */
function AiModelSection() {
  const [info, setInfo] = useState<ModelInfo | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [choice, setChoice] = useState<AiChoice>({});
  const [asking, setAsking] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [checking, setChecking] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [saved, setSaved] = useState(false);
  const savedTimer = useRef<ReturnType<typeof setTimeout>>();

  const load = useCallback(async () => {
    setFailed(null);
    const c = loadAiChoice();
    setChoice(c);
    try {
      setInfo(await getModelInfo(c.passcode));
    } catch (e) {
      setFailed(e instanceof Error ? e.message : "Could not reach the server.");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const canChoose = !!info && (info.mode === "open" || info.unlocked);
  const stale = !!info && !canChoose && hasChoice(choice);

  function store(next: AiChoice) {
    setChoice(next);
    saveAiChoice(next);
    setSaved(true);
    clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setSaved(false), 2200);
  }

  async function unlock(e: React.FormEvent) {
    e.preventDefault();
    const code = passcode.trim();
    if (!code) return;
    setChecking(true);
    setWrong(false);
    try {
      const i = await getModelInfo(code);
      if (i.unlocked) {
        setInfo(i);
        store({ ...choice, passcode: code });
        setAsking(false);
        setPasscode("");
      } else {
        setWrong(true);
      }
    } catch (err) {
      setFailed(err instanceof Error ? err.message : "Could not reach the server.");
    } finally {
      setChecking(false);
    }
  }

  function lock() {
    saveAiChoice({});
    setChoice({});
    void load();
  }

  return (
    <div className="mt-12">
      <div className="flex items-baseline justify-between gap-3">
        <Label>AI model</Label>
        <span aria-live="polite"
          className={cn("label transition-opacity duration-300", saved ? "opacity-100" : "opacity-0")}>
          Saved &middot; applies from the next question
        </span>
      </div>
      <Divider className="mt-3" />

      {!info && !failed && (
        <div className="space-y-3 py-6">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-10 w-full max-w-md" />
        </div>
      )}
      {failed && (
        <div className="py-6">
          <ErrorState title="Could not load the model settings" body={failed} onRetry={() => void load()} />
        </div>
      )}

      {info && (
        <div className="divide-y divide-ink-200 dark:divide-ink-800">
          {stale && (
            <div className="py-6">
              <div className="border-l-2 border-amber-600 py-1 pl-4">
                <p className="text-sm font-medium text-ink-950 dark:text-ink-50">
                  The saved model choice is no longer accepted
                </p>
                <p className="mt-1 text-sm text-ink-600 dark:text-ink-400">
                  Interviews in this browser will stop with an error until you enter the
                  passcode again or clear the choice.
                </p>
                <Button size="sm" variant="secondary" className="mt-3" onClick={lock}>
                  Clear the choice
                </Button>
              </div>
            </div>
          )}

          <Row title="Interviewer & report"
            body="Writes every question, each follow-up and the full report.">
            {canChoose ? (
              <ModelPicker name="Interviewer" options={info.models} efforts={info.efforts}
                model={choice.model} effort={choice.modelEffort}
                defaultModel={info.defaults.model} defaultEffort={info.defaults.effort}
                onModel={(m) => store({ ...choice, model: m })}
                onEffort={(e) => store({ ...choice, modelEffort: e })} />
            ) : (
              <p className="pt-1 text-sm text-ink-700 dark:text-ink-300">
                {info.defaults.model}
                <span className="text-ink-400"> &middot; {EFFORT_LABEL[info.defaults.effort as Effort] ?? info.defaults.effort} effort</span>
              </p>
            )}
          </Row>

          <Row title="Answer checker"
            body="Judges each answer and decides whether to follow up. It runs after every answer, so a slower model here slows every turn.">
            {canChoose ? (
              <ModelPicker name="Answer checker" options={info.models} efforts={info.efforts}
                model={choice.checker} effort={choice.checkerEffort}
                defaultModel={info.defaults.checker} defaultEffort={info.defaults.effort}
                onModel={(m) => store({ ...choice, checker: m })}
                onEffort={(e) => store({ ...choice, checkerEffort: e })} />
            ) : (
              <p className="pt-1 text-sm text-ink-700 dark:text-ink-300">
                {info.defaults.checker}
                <span className="text-ink-400"> &middot; {EFFORT_LABEL[info.defaults.effort as Effort] ?? info.defaults.effort} effort</span>
              </p>
            )}
          </Row>

          {!canChoose && info.mode === "passcode" && (
            <Row title="Change the model"
              body="Limited to the team. The passcode unlocks it in this browser only.">
              {asking ? (
                <form onSubmit={unlock} className="space-y-2">
                  <div className="flex gap-2">
                    <Input type="password" autoComplete="off" autoFocus aria-label="Passcode"
                      placeholder="Passcode" value={passcode}
                      onChange={(e) => { setPasscode(e.target.value); setWrong(false); }} />
                    <Button type="submit" loading={checking} disabled={!passcode.trim()}>Unlock</Button>
                  </div>
                  {wrong && <p className="text-xs text-rose-700 dark:text-rose-400">That passcode is not right.</p>}
                </form>
              ) : (
                <Button variant="secondary" onClick={() => setAsking(true)}>Enter passcode</Button>
              )}
            </Row>
          )}

          {canChoose && (
            <Row title="Reset"
              body="Back to the server's defaults. Choices are saved in this browser only.">
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" disabled={!hasChoice(choice)}
                  onClick={() => store({ passcode: choice.passcode })}>
                  Use server defaults
                </Button>
                {info.mode === "passcode" && (
                  <Button variant="ghost" onClick={lock}>Lock this browser</Button>
                )}
              </div>
            </Row>
          )}
        </div>
      )}
    </div>
  );
}

export default function Settings() {
  const [voice, setVoice] = useState(true);
  const [autoSend, setAutoSend] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <AppShell>
      <h1 className="text-h1 font-medium text-ink-900 dark:text-ink-50">Settings</h1>
      <p className="mt-1.5 text-sm text-ink-600 dark:text-ink-400">Account, interview behaviour and your data.</p>

      <div className="mt-10">
        <Label>Account</Label>
        <Divider className="mt-3" />
        <div className="divide-y divide-ink-200 dark:divide-ink-800">
          <Row title="Email" body="Used to sign in and to send your reports.">
            <Input defaultValue="nehaiitd@gmail.com" type="email" />
          </Row>
          <Row title="Display name" body="Shown on reports you share.">
            <Input defaultValue="Ojus Gupta" />
          </Row>
        </div>
      </div>

      <div className="mt-12">
        <Label>Interview</Label>
        <Divider className="mt-3" />
        <div className="divide-y divide-ink-200 dark:divide-ink-800">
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
              <span className="text-sm text-ink-600 dark:text-ink-400">{voice ? "On" : "Off"}</span>
            </div>
          </Row>
          <Row title="Auto-send after speaking" body="Sends three seconds after you stop, unless you cancel.">
            <div className="flex items-center gap-3">
              <Toggle on={autoSend} onChange={setAutoSend} label="Auto-send" />
              <span className="text-sm text-ink-600 dark:text-ink-400">{autoSend ? "On" : "Off"}</span>
            </div>
          </Row>
        </div>
      </div>

      <AiModelSection />

      <div className="mt-12">
        <Label>Data</Label>
        <Divider className="mt-3" />
        <div className="divide-y divide-ink-200 dark:divide-ink-800">
          <Row title="Where your answers go" body="Interview text is sent to the configured model provider to generate questions and analysis. Nothing is stored on our servers.">
            <p className="rounded-lg border border-ink-200 p-3 text-sm text-ink-600 dark:border-ink-800 dark:text-ink-400">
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
