"use client";
import { Play, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Debrief } from "@/components/pitch/Debrief";
import { MicOrb } from "@/components/pitch/MicOrb";
import { Button, Chip, ErrorState, Label, Logo, Progress, Skeleton, cn } from "@/components/ui";
import {
  ApiError, api,
  type PitchDebrief, type PitchPhase,
} from "@/lib/api";
import { usePitch } from "@/lib/usePitch";
import { resolveFullReport } from "@/lib/report-loader";
import type { FullReport } from "@/lib/report-types";
import type { Message } from "@/lib/types";

const TOTAL_QUESTIONS = 8;
const PHASE_LABEL: Record<PitchPhase, string> = {
  opening: "Opening", grilling: "Questions", closing: "Final question", done: "Finished",
};

export default function PitchPage({ params }: { params: { id: string } }) {
  return <PitchRoom key={params.id} params={params} />;
}

function PitchRoom({ params }: { params: { id: string } }) {
  const router = useRouter();
  const [report, setReport] = useState<FullReport | null>(null);
  const [started, setStarted] = useState(false);
  const [history, setHistory] = useState<Message[]>([]);
  const [phase, setPhase] = useState<PitchPhase>("opening");
  const [asked, setAsked] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [debrief, setDebrief] = useState<PitchDebrief | null>(null);
  const [debriefing, setDebriefing] = useState(false);

  const stateRef = useRef({ history: [] as Message[], phase: "opening" as PitchPhase, asked: 0 });
  const bootRef = useRef(false);

  const advanceRef = useRef<(text?: string) => Promise<void>>(async () => {});
  const sending = useRef(false);
  const pendingAnswer = useRef<string | undefined>(undefined);
  const answer = useCallback((text: string) => { void advanceRef.current(text); }, []);
  const voice = usePitch(answer);
  const voiceRef = useRef(voice);
  useEffect(() => { voiceRef.current = voice; advanceRef.current = advance; });

  useEffect(() => {
    let cancelled = false;
    resolveFullReport(params.id).then(r => {
      if (cancelled) return;
      if (r) setReport(r);
      else setError("No report found. Generate one first, then come back.");
    }).catch(e => { if (!cancelled) setError(e instanceof ApiError ? e.message : "Could not retrieve this report."); });
    return () => { cancelled = true; };
  }, [params.id]);

  useEffect(() => {
    if (!started || debrief) return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [started, debrief]);

  async function advance(founderText?: string) {
    const r = report;
    if (!r || sending.current) return;
    sending.current = true;
    pendingAnswer.current = founderText ?? pendingAnswer.current;
    founderText = pendingAnswer.current;
    const cur = stateRef.current;
    const withAnswer: Message[] = founderText
      ? [...cur.history, { id: `f${cur.history.length}`, role: "founder", text: founderText }]
      : cur.history;
    if (founderText) setHistory(withAnswer);

    try {
      const res = await api.pitchTurn({
        profile: r.profile, report: r as never,
        history: withAnswer, phase: cur.phase, asked: cur.asked,
      });
      pendingAnswer.current = undefined;
      const next = [...withAnswer, res.reply];
      stateRef.current = { history: next, phase: res.phase, asked: res.asked };
      setHistory(next); setPhase(res.phase); setAsked(res.asked);

      if (res.done) {
        voiceRef.current.say(res.reply.text, { thenListen: false });
        void runDebrief(next);
      } else {
        voiceRef.current.say(res.reply.text);
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
      voiceRef.current.stopAll();
    } finally { sending.current = false; }
  }

  async function runDebrief(finalHistory: Message[]) {
    if (!report) return;
    setDebriefing(true);
    try {
      const d = await api.pitchDebrief(report.profile, report as never, finalHistory);
      setDebrief(d);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally { setDebriefing(false); }
  }

  async function begin() {
    if (bootRef.current || !report) return;
    bootRef.current = true;
    try {
      await voice.start();          // must await: mic permission gates everything after it
    } catch {
      bootRef.current = false;
      return;                       // usePitch has already surfaced the reason
    }
    setStarted(true);
    void advance();
  }

  function reset() {
    voice.stopAll();
    bootRef.current = false;
    pendingAnswer.current = undefined;
    stateRef.current = { history: [], phase: "opening", asked: 0 };
    setHistory([]); setPhase("opening"); setAsked(0);
    setDebrief(null); setElapsed(0); setStarted(false); setError(null);
  }

  const mmss = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`;
  const lastAi = [...history].reverse().find((m) => m.role === "ai");
  const lastFounder = [...history].reverse().find((m) => m.role === "founder");
  const weakest = report ? [...report.scores].sort((a, b) => a.score - b.score).slice(0, 3) : [];

  /* ---------- debrief ---------- */
  if (debrief && report) {
    return (
      <div className="min-h-screen">
        <header className="border-b border-ink-200 dark:border-ink-800">
          <div className="mx-auto flex h-14 max-w-[680px] items-center justify-between px-6">
            <Link href="/" aria-label="Aiventra home"><Logo size={22} /></Link>
            <Link href={`/report/${params.id}`} aria-label="Close"
              className="grid h-7 w-7 place-items-center rounded text-ink-400 hover:bg-ink-100 dark:hover:bg-ink-900">
              <X size={15} />
            </Link>
          </div>
        </header>
        <Debrief data={debrief} reportId={params.id} onRetry={reset} />
      </div>
    );
  }

  /* ---------- lobby ---------- */
  if (!started) {
    return (
      <div className="flex min-h-screen flex-col">
        <header className="border-b border-ink-200 dark:border-ink-800">
          <div className="mx-auto flex h-14 max-w-[560px] items-center justify-between px-6">
            <Link href="/" aria-label="Aiventra home"><Logo size={22} /></Link>
            <Link href={`/report/${params.id}`} aria-label="Close"
              className="grid h-7 w-7 place-items-center rounded text-ink-400 hover:bg-ink-100 dark:hover:bg-ink-900">
              <X size={15} />
            </Link>
          </div>
        </header>

        <div className="mx-auto w-full max-w-[560px] px-6 py-14">
          <Label>Mock pitch</Label>
          <h1 className="mt-4 text-h1 font-medium text-ink-900 dark:text-ink-50">
            You&rsquo;re about to meet an investor
          </h1>

          {!report ? (
            error ? <div className="mt-6"><ErrorState body={error} /></div>
              : <div className="mt-6 space-y-2"><Skeleton className="h-5 w-3/4" /><Skeleton className="h-5 w-1/2" /></div>
          ) : (
            <>
              <p className="measure mt-3 text-base text-ink-600 dark:text-ink-400">
                They have read your report. They will open by asking you to pitch, then spend the
                meeting on the parts where you scored worst. Spoken, in real time — you talk, they
                answer back.
              </p>

              <div className="mt-8">
                <Label>They will go after</Label>
                <ul className="mt-3 space-y-2">
                  {weakest.map((s) => (
                    <li key={s.key} className="flex items-baseline gap-3 text-sm">
                      <span className="num w-8 shrink-0 text-rose-700 dark:text-rose-400">{s.score.toFixed(1)}</span>
                      <span className="text-ink-800 dark:text-ink-200">{s.label}</span>
                      <span className="text-ink-500 dark:text-ink-400">— {s.reason}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 space-y-2 text-sm text-ink-500 dark:text-ink-400">
                <p>· About 8 questions, roughly 10 minutes.</p>
                <p>· Speak naturally. It sends when you stop talking.</p>
                <p>· You can cut them off mid-sentence, like a real meeting.</p>
              </div>

              {!voice.supported && (
                <p className="mt-6 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-400">
                  Voice needs Chrome or Edge. In other browsers use the text version instead.
                </p>
              )}
              {voice.error && (
                <p className="mt-6 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-400">
                  {voice.error}
                </p>
              )}

              <div className="mt-10 flex flex-wrap gap-2">
                <Button size="lg" onClick={() => void begin()} disabled={!voice.supported} icon={<Play size={15} />}>
                  Start the meeting
                </Button>
                <Link href={`/investor/${params.id}`}>
                  <Button size="lg" variant="secondary">Text version</Button>
                </Link>
              </div>
              <p className="mt-3 text-xs text-ink-400">
                Your browser sends audio to its speech service for transcription.
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  /* ---------- the room ---------- */
  return (
    <div className="flex h-screen flex-col">
      <header className="shrink-0 border-b border-ink-200 dark:border-ink-800">
        <div className="mx-auto flex h-14 max-w-[720px] items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-ink-900 text-[10px] font-semibold text-white dark:bg-ink-100 dark:text-ink-900">
              VC
            </span>
            <div>
              <p className="text-sm font-medium text-ink-900 dark:text-ink-100">Seed investor</p>
              <p className="text-xs text-ink-500 dark:text-ink-400">{PHASE_LABEL[phase]}</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <span className="num text-sm text-ink-500 dark:text-ink-400">{mmss}</span>
            <button onClick={() => { voice.stopAll(); router.push(`/report/${params.id}`); }}
              aria-label="Leave the meeting"
              className="grid h-7 w-7 place-items-center rounded text-ink-400 hover:bg-ink-100 dark:hover:bg-ink-900">
              <X size={15} />
            </button>
          </div>
        </div>
        <div className="mx-auto max-w-[720px] px-6 pb-3">
          <Progress value={(Math.min(asked, TOTAL_QUESTIONS) / TOTAL_QUESTIONS) * 100} />
        </div>
      </header>

      <div className="flex flex-1 flex-col items-center justify-center px-6">
        <div className="w-full max-w-[620px]">
          {error ? (
            <ErrorState body={error} onRetry={() => { setError(null); if (stateRef.current.phase === "done") void runDebrief(stateRef.current.history); else void advance(); }} />
          ) : debriefing ? (
            <div className="text-center">
              <p className="text-h2 text-ink-900 dark:text-ink-50">Writing up the meeting…</p>
              <p className="mt-2 text-sm text-ink-500 dark:text-ink-400">Scoring how you handled it.</p>
            </div>
          ) : (
            <>
              {lastFounder && (
                <p className="mb-8 text-center text-sm text-ink-400 dark:text-ink-400">
                  You said: &ldquo;{lastFounder.text.slice(0, 120)}{lastFounder.text.length > 120 ? "…" : ""}&rdquo;
                </p>
              )}

              <p className={cn(
                "text-center text-2xl leading-snug text-ink-900 transition-opacity duration-300 dark:text-ink-50",
                voice.state === "thinking" && "opacity-40"
              )}>
                {lastAi?.text ?? "…"}
              </p>

              {voice.transcript && (
                <p className="mt-8 text-center text-base text-ink-500 dark:text-ink-400">
                  {voice.transcript}
                </p>
              )}
            </>
          )}
        </div>
      </div>

      <div className="shrink-0 pb-10">
        <div className="mx-auto flex max-w-[720px] flex-col items-center gap-5 px-6">
          <MicOrb state={voice.state} level={voice.level} muted={voice.muted} onToggle={voice.toggleMute} />
          <div className="flex items-center gap-3">
            {voice.state === "investor-speaking" && (
              <button onClick={voice.interrupt}
                className="text-xs font-medium text-ink-500 dark:text-ink-400 underline underline-offset-4 hover:text-ink-900 dark:hover:text-ink-200">
                Cut in
              </button>
            )}
            {voice.state === "listening" && (
              <button onClick={voice.submitNow}
                className="text-xs font-medium text-ink-500 dark:text-ink-400 underline underline-offset-4 hover:text-ink-900 dark:hover:text-ink-200">
                Done answering
              </button>
            )}
            <Chip>{asked} of {TOTAL_QUESTIONS}</Chip>
          </div>
          {voice.error && <p className="text-xs text-rose-600 dark:text-rose-400">{voice.error}</p>}
        </div>
      </div>
    </div>
  );
}
