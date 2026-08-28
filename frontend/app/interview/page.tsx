"use client";
import { CornerDownLeft, Keyboard, Mic, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { VoiceBar } from "@/components/VoiceBar";
import { Button, ErrorState, Logo, Progress, Skeleton, Textarea, cn } from "@/components/ui";
import { ApiError, api, loadSession, saveSession } from "@/lib/api";
import { useVoice } from "@/lib/useVoice";
import type { AreaState, Message, StartupProfile, Turn, Verdict } from "@/lib/types";
import type { Depth } from "@/lib/report-types";

const VERDICT: Record<Verdict, { label: string; cls: string }> = {
  answered: { label: "Answered", cls: "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-400" },
  vague: { label: "Too vague", cls: "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-400" },
  dodged: { label: "Dodged", cls: "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-400" },
  conceded: { label: "Noted", cls: "bg-stone-100 text-stone-600 dark:bg-stone-900 dark:text-stone-400" },
};

const DOT: Record<Verdict, string> = {
  answered: "bg-emerald-600 dark:bg-emerald-500",
  vague: "bg-amber-600 dark:bg-amber-500",
  dodged: "bg-rose-600 dark:bg-rose-500",
  conceded: "bg-stone-400 dark:bg-stone-600",
};

export default function Interview() {
  const router = useRouter();
  const [profile, setProfile] = useState<StartupProfile | null>(null);
  const [depth, setDepth] = useState<Depth>("full");
  const [messages, setMessages] = useState<Message[]>([]);
  const [checklist, setChecklist] = useState<AreaState[]>([]);
  const [transcript, setTranscript] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showText, setShowText] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const sendRef = useRef<(t: string) => void>(() => {});
  const voice = useVoice((t) => sendRef.current(t));

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const s = loadSession();
    if (!s.profile) { router.push("/onboarding"); return; }
    setProfile(s.profile);
    const d: Depth = s.depth ?? "full";
    setDepth(d);
    api.startInterview(s.profile, d)
      .then(({ reply, checklist }) => {
        setMessages([reply]);
        setChecklist(checklist);
        setTranscript([{ area: reply.area, question: reply.text }]);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : String(e)));
  }, [router]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, thinking]);
  useEffect(() => { sendRef.current = (t: string) => { void send(t); }; });

  const lastAi = [...messages].reverse().find((m) => m.role === "ai");
  const spokenFor = useRef<string | null>(null);
  useEffect(() => {
    if (!voice.enabled || !lastAi || done) return;
    if (spokenFor.current === lastAi.id) return;
    spokenFor.current = lastAi.id;
    voice.ask(lastAi.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.enabled, lastAi?.id, done]);

  useEffect(() => {
    if (voice.phase === "off" && voice.transcript && !thinking) {
      setDraft(voice.transcript);
      voice.setTranscript("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.phase]);

  async function send(override?: string) {
    const text = (override ?? draft).trim();
    if (!text || thinking || done || !profile) return;
    setDraft(""); setError(null);
    setMessages((m) => [...m, { id: `f${transcript.length}`, role: "founder", text }]);
    setThinking(true);
    try {
      const res = await api.submitAnswer({ profile, depth, checklist, transcript, answer: text });
      const closed: Turn[] = transcript.map((t, i) =>
        i === transcript.length - 1 ? { ...t, answer: text, verdict: res.reply.verdict } : t
      );
      const next = res.done ? closed : [...closed, { area: res.reply.area, question: res.reply.text }];
      setTranscript(next); setChecklist(res.checklist);
      setMessages((m) => [...m, res.reply]);
      saveSession({ profile, depth, transcript: next, checklist: res.checklist });
      if (res.done) { setDone(true); voice.stopAll(); }
      else if (voice.enabled) voice.ask(res.reply.text);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
      setDraft(text);
      setMessages((m) => m.slice(0, -1));
    } finally { setThinking(false); }
  }

  const answered = checklist.filter((c) => c.verdict).length;
  const total = checklist.length || 8;
  const currentArea = transcript[transcript.length - 1]?.area;

  return (
    <div className="flex h-screen flex-col">
      {/* header doubles as the progress indicator */}
      <header className="shrink-0 border-b border-stone-200 dark:border-stone-800">
        <div className="mx-auto flex h-14 max-w-[760px] items-center justify-between px-6">
          <Logo size={22} />
          <div className="flex items-center gap-3">
            {voice.enabled && (
              <button
                onClick={() => void voice.toggle()}
                title="Switch to typing"
                className="inline-flex h-7 items-center gap-1.5 rounded px-2 text-xs font-medium text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 dark:hover:bg-stone-900 dark:hover:text-stone-100"
              >
                <Keyboard size={12} /> Type instead
              </button>
            )}
            <ThemeToggle />
            <button onClick={() => router.push("/dashboard")} aria-label="Leave interview"
              className="grid h-7 w-7 place-items-center rounded text-stone-400 hover:bg-stone-100 hover:text-stone-900 dark:hover:bg-stone-900 dark:hover:text-stone-100">
              <X size={15} />
            </button>
          </div>
        </div>
        <div className="mx-auto max-w-[760px] px-6 pb-3">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="text-stone-500 dark:text-stone-500">
              {currentArea ? checklist.find((c) => c.area === currentArea)?.label ?? "Interview" : "Interview"}
            </span>
            <span className="num text-stone-400">{answered} of {total} covered</span>
          </div>
          <Progress value={(answered / total) * 100} />
          <div className="mt-2 flex gap-1" aria-hidden="true">
            {checklist.map((c) => (
              <span key={c.area} title={c.label}
                className={cn(
                  "h-0.5 flex-1 rounded-full transition-colors",
                  c.verdict ? DOT[c.verdict] : c.area === currentArea ? "bg-stone-400 dark:bg-stone-600" : "bg-stone-200 dark:bg-stone-800"
                )} />
            ))}
          </div>
        </div>
      </header>

      {/* conversation */}
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[760px] space-y-7 px-6 py-10">
          {messages.length === 0 && !error && (
            <div className="space-y-3"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-5 w-1/3" /></div>
          )}

          {messages.map((m) =>
            m.role === "founder" ? (
              <div key={m.id} className="animate-fade-up flex justify-end">
                <p className="max-w-[85%] rounded-lg rounded-br-sm bg-stone-900 px-4 py-2.5 text-sm text-white dark:bg-stone-100 dark:text-stone-900">
                  {m.text}
                </p>
              </div>
            ) : (
              <div key={m.id} className="animate-fade-up">
                {m.verdict && (
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", VERDICT[m.verdict].cls)}>
                      {VERDICT[m.verdict].label}
                    </span>
                    {m.missing && <span className="text-xs text-stone-500 dark:text-stone-500">{m.missing}</span>}
                  </div>
                )}
                {m.isFollowUp ? (
                  <div className="border-l-2 border-amber-500 pl-4">
                    <span className="mb-1.5 block text-micro font-semibold uppercase text-amber-700 dark:text-amber-500">
                      Following up
                    </span>
                    <p className="text-lg leading-relaxed text-stone-900 dark:text-stone-100">{m.text}</p>
                  </div>
                ) : (
                  <p className="text-lg leading-relaxed text-stone-900 dark:text-stone-100">{m.text}</p>
                )}
              </div>
            )
          )}

          {thinking && (
            <div className="flex gap-1.5" aria-label="Thinking">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-1.5 w-1.5 animate-pulse2 rounded-full bg-stone-400 dark:bg-stone-600"
                  style={{ animationDelay: `${i * 0.16}s` }} />
              ))}
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>

      {/* composer */}
      <div className="shrink-0 border-t border-stone-200 bg-stone-50 dark:border-stone-800 dark:bg-[#0A0A0B]">
        <div className="mx-auto max-w-[760px] space-y-3 px-6 py-4">
          {error && <ErrorState body={error} onRetry={() => setError(null)} />}
          <VoiceBar
            phase={voice.phase} transcript={voice.transcript} error={voice.error}
            remaining={voice.countdownRemaining} total={voice.countdownTotal} level={voice.level}
            onCancel={voice.cancelCountdown} onStopListening={voice.stopListeningNow} onInterrupt={voice.interrupt}
          />

          {done ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-stone-600 dark:text-stone-400">
                Interview complete. {answered} of {total} areas covered.
              </p>
              <Button size="lg" onClick={() => router.push("/analyzing")}>Generate report</Button>
            </div>
          ) : !voice.enabled && voice.supported && !showText ? (
            /* Voice is the default path here. Typing is the fallback. */
            <div className="py-1">
              <button
                onClick={() => void voice.toggle()}
                disabled={messages.length === 0}
                className="group flex w-full items-center gap-4 rounded-lg border border-stone-300 bg-white px-5 py-4 text-left transition-colors hover:border-stone-900 disabled:opacity-40 dark:border-stone-700 dark:bg-stone-950 dark:hover:border-stone-300"
              >
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-stone-900 text-white transition-transform group-hover:scale-105 dark:bg-stone-100 dark:text-stone-900">
                  <Mic size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-medium text-stone-900 dark:text-stone-50">
                    Answer out loud
                  </span>
                  <span className="mt-0.5 block text-sm text-stone-500 dark:text-stone-400">
                    The interviewer reads each question and listens for your answer. Closer to a real meeting, and faster than typing.
                  </span>
                </span>
              </button>
              <button
                onClick={() => setShowText(true)}
                className="mt-3 inline-flex items-center gap-1.5 text-sm text-stone-500 underline underline-offset-4 hover:text-stone-900 dark:hover:text-stone-200"
              >
                <Keyboard size={13} /> I&rsquo;d rather type
              </button>
            </div>
          ) : (
            <>
              <Textarea
                rows={3} value={draft} onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send(); }}
                placeholder="Answer in your own words. Vague answers get followed up."
                disabled={thinking || messages.length === 0}
                aria-label="Your answer"
              />
              <div className="flex items-center justify-between gap-3">
                {!voice.enabled && voice.supported ? (
                  <button
                    onClick={() => void voice.toggle()}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-700 underline underline-offset-4 hover:text-stone-900 dark:text-stone-300 dark:hover:text-stone-100"
                  >
                    <Mic size={13} /> Switch to voice
                  </button>
                ) : (
                  <span className="hidden items-center gap-1 text-xs text-stone-400 sm:flex">
                    <CornerDownLeft size={11} /> Cmd + Enter to send
                  </span>
                )}
                <Button onClick={() => send()} disabled={!draft.trim() || thinking} loading={thinking} className="ml-auto">
                  Send
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
