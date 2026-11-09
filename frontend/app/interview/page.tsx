"use client";
import { Check, CornerDownLeft, Keyboard, Mic, X } from "lucide-react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { VoiceBar } from "@/components/VoiceBar";
import { HelpPanel, Terms } from "@/components/Term";
import { Button, ErrorState, Logo, Progress, Skeleton, Textarea, cn } from "@/components/ui";
import { ApiError, api, loadSession, memoryApi, saveSession } from "@/lib/api";
import { badgeFor, describeChoice } from "@/lib/ai";
import { useVoice } from "@/lib/useVoice";
import type {
  AreaState, Message, OpenCommitment, StartupProfile, Turn, Verdict,
} from "@/lib/types";
import type { Depth } from "@/lib/report-types";

/* Labels describe the ANSWER, never the person. "Dodged" is deliberately gone —
   an incomplete answer is usually an unclear question, and saying so was making
   people feel accused. */
const VERDICT: Record<Verdict, { label: string; cls: string }> = {
  answered: { label: "Got it", cls: "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-400" },
  vague: { label: "A bit more detail would help", cls: "bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-400" },
  unclear: { label: "Let me rephrase that", cls: "bg-ink-100 text-ink-700 dark:bg-ink-900 dark:text-ink-300" },
  conceded: { label: "Noted \u2014 that's useful to know", cls: "bg-ink-100 text-ink-600 dark:bg-ink-900 dark:text-ink-400" },
  dodged: { label: "Let's come back to this", cls: "bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-400" },
};

/** Must match questioner.FREEFORM on the backend. This chip opens the text box
    rather than being sent as an answer. */
const FREEFORM = "Something else — let me type it";
/** Must match questioner.CONCEDE on the backend. An honest "I don't know" rules
    out the other options, so it always sends on its own, even when the rest of
    the options can be combined. */
const CONCEDE = "I have not looked into this yet";
/** How several tapped options become one answer in the founder's own words. */
const JOIN = "; ";

const DOT: Record<Verdict, string> = {
  answered: "bg-emerald-600 dark:bg-emerald-500",
  vague: "bg-amber-600 dark:bg-amber-500",
  unclear: "bg-ink-300 dark:bg-ink-700",
  conceded: "bg-ink-400 dark:bg-ink-600",
  dodged: "bg-amber-600 dark:bg-amber-500",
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
  /** Options tapped so far on a multi-select question. Sent together as one
      answer, optionally with whatever was typed. Cleared on every new question. */
  const [picked, setPicked] = useState<string[]>([]);
  /** Consecutive "what do you mean?" replies. After a few, the wording is our
      problem, so the backend stops explaining and rephrases instead. */
  const [helpCount, setHelpCount] = useState(0);
  /** True once every area has enough for a report. The interview keeps going
      after this, asking for specifics — but nobody is held captive. */
  const [canFinish, setCanFinish] = useState(false);
  /** What the interview remembers about this founder, shown before question one.
      A memory nobody can see is indistinguishable from no memory. */
  const [remembered, setRemembered] = useState("");
  const [briefing, setBriefing] = useState("");
  const [openCommitments, setOpenCommitments] = useState<OpenCommitment[]>([]);
  /** The model chosen in Settings → AI model, if any. Shown so a test run is
      never mistaken for the default setup. Read after mount: it lives in storage. */
  const [aiBadge, setAiBadge] = useState<{ short: string; full: string } | null>(null);
  useEffect(() => {
    const short = badgeFor();
    setAiBadge(short ? { short, full: describeChoice() ?? short } : null);
  }, []);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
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
    api.startInterview(s.profile, d, "seed_vc", s.startupId)
      .then((res) => {
        setMessages([res.reply]);
        setChecklist(res.checklist);
        setTranscript([{ area: res.reply.area, question: res.reply.text }]);
        setRemembered(res.remembered ?? "");
        setOpenCommitments(res.openCommitments ?? []);
        // The machine-readable briefing rides along with every turn, because the
        // server keeps no session state.
        setBriefing((res.checklist ?? [])
          .filter((c) => c.known)
          .map((c) => `- ${c.label}: ${c.known}`)
          .join("\n"));
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : String(e)));
  }, [router]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, thinking]);
  useEffect(() => { sendRef.current = (t: string) => { void send(t); }; });

  const lastAi = [...messages].reverse().find((m) => m.role === "ai");
  // A new question means a clean slate of tapped options.
  useEffect(() => { setPicked([]); }, [lastAi?.id]);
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

  /** "Last time you said you would speak to ten students. Did you?" — the
      question no chatbot can ask. Optimistic: the answer matters more than the
      write succeeding. */
  async function resolve(id: string, status: "done" | "abandoned") {
    setOpenCommitments((cs) => cs.filter((c) => c.id !== id));
    try {
      await memoryApi.setCommitment(id, status);
    } catch (e) {
      console.warn("could not record that", e);
    }
  }

  /** Toggle an option on a multi-select question. */
  function toggle(o: string) {
    setPicked((p) => (p.includes(o) ? p.filter((x) => x !== o) : [...p, o]));
  }

  /** `tapped` is true when the answer is only options, nothing typed or spoken.
      Voice also calls send() with an override, so it cannot be inferred from that. */
  async function send(override?: string, tapped = false) {
    // With no override, the answer is everything tapped plus anything typed —
    // in the order the founder chose them, so the transcript reads as their words.
    const typed = draft.trim();
    const text = (override !== undefined
      ? override
      : [...picked, typed].filter(Boolean).join(JOIN)).trim();
    const onlyTapped = tapped || (override === undefined && picked.length > 0 && !typed);
    if (!text || thinking || done || !profile) return;
    setDraft(""); setPicked([]); setError(null);
    setMessages((m) => [...m, { id: `f${transcript.length}`, role: "founder", text }]);
    setThinking(true);
    try {
      const res = await api.submitAnswer({
        profile, depth, checklist, transcript, answer: text, helpCount,
        tapped: onlyTapped, remembered: briefing,
      });

      // They asked us to explain. Show the reply, leave the question standing:
      // the transcript and checklist are untouched, so a request for help can
      // never be read back as an answer when the report is built.
      if (res.reply.isHelp) {
        setHelpCount((n) => n + 1);
        setMessages((m) => [...m, res.reply]);
        if (voice.enabled) voice.ask(res.reply.text);
        return;
      }
      setHelpCount(0);

      const closed: Turn[] = transcript.map((t, i) =>
        i === transcript.length - 1 ? { ...t, answer: text, verdict: res.reply.verdict } : t
      );
      const next = res.done ? closed : [...closed, { area: res.reply.area, question: res.reply.text }];
      setTranscript(next); setChecklist(res.checklist);
      setCanFinish(Boolean(res.canFinish));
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
      <header className="shrink-0 border-b border-ink-200 dark:border-ink-800">
        <div className="mx-auto flex h-14 max-w-[760px] items-center justify-between px-6">
          <Link href="/" aria-label="Aiventra home"><Logo size={22} /></Link>
          <div className="flex items-center gap-3">
            {aiBadge && (
              <Link href="/settings" title={`Model chosen in Settings: ${aiBadge.full}`}
                className="inline-flex h-6 items-center gap-1.5 rounded-full bg-accent-500/10 px-2.5 font-mono text-mono-sm uppercase text-accent-700 transition-colors hover:bg-accent-500/15 dark:text-accent-400">
                <span className="h-1.5 w-1.5 rounded-full bg-accent-500" aria-hidden="true" />
                {aiBadge.short}
              </Link>
            )}
            <HelpPanel />
            {voice.enabled && (
              <button
                onClick={() => void voice.toggle()}
                title="Switch to typing"
                className="inline-flex h-7 items-center gap-1.5 rounded px-2 text-xs font-medium text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-900 dark:hover:bg-ink-900 dark:hover:text-ink-100"
              >
                <Keyboard size={12} /> Type instead
              </button>
            )}
            <ThemeToggle />
            <button onClick={() => router.push("/dashboard")} aria-label="Leave interview"
              className="grid h-7 w-7 place-items-center rounded text-ink-400 hover:bg-ink-100 hover:text-ink-900 dark:hover:bg-ink-900 dark:hover:text-ink-100">
              <X size={15} />
            </button>
          </div>
        </div>
        <div className="mx-auto max-w-[760px] px-6 pb-3">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="text-ink-500 dark:text-ink-500">
              {currentArea ? checklist.find((c) => c.area === currentArea)?.label ?? "Interview" : "Interview"}
            </span>
            <span className="num text-ink-400">{answered} of {total} covered</span>
          </div>
          <Progress value={(answered / total) * 100} />
          <div className="mt-2 flex gap-1" aria-hidden="true">
            {checklist.map((c) => (
              <span key={c.area} title={c.label}
                className={cn(
                  "h-0.5 flex-1 rounded-full transition-colors",
                  c.verdict ? DOT[c.verdict] : c.area === currentArea ? "bg-ink-400 dark:bg-ink-600" : "bg-ink-200 dark:bg-ink-800"
                )} />
            ))}
          </div>
        </div>
      </header>

      {/* conversation */}
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[760px] space-y-7 px-6 py-10">
          {/* What we remember, before the first question. This is the whole
              difference between a product and a chatbot, so it is said plainly. */}
          {remembered && (
            <div className="rounded-lg border border-ink-200 bg-white px-5 py-4 dark:border-ink-800 dark:bg-ink-950">
              <span className="mb-2 block text-micro font-semibold uppercase text-ink-400">
                What I remember
              </span>
              <p className="text-sm leading-relaxed text-ink-700 dark:text-ink-300">{remembered}</p>

              {!!openCommitments.length && (
                <div className="mt-4 border-t border-ink-200 pt-4 dark:border-ink-800">
                  <span className="mb-2 block text-micro font-semibold uppercase text-ink-400">
                    Last time you said you would
                  </span>
                  <ul className="space-y-2.5">
                    {openCommitments.map((c) => (
                      <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm text-ink-700 dark:text-ink-300">{c.text}</span>
                        <span className="flex gap-2">
                          <button
                            onClick={() => void resolve(c.id, "done")}
                            className="rounded-full border border-ink-300 px-2.5 py-1 text-xs text-ink-700 transition-colors hover:border-emerald-600 hover:text-emerald-700 dark:border-ink-700 dark:text-ink-300">
                            I did it
                          </button>
                          <button
                            onClick={() => void resolve(c.id, "abandoned")}
                            className="rounded-full border border-ink-300 px-2.5 py-1 text-xs text-ink-500 transition-colors hover:border-ink-500 dark:border-ink-700">
                            Not yet
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {messages.length === 0 && !error && (
            <div className="space-y-3"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-5 w-1/3" /></div>
          )}

          {messages.map((m) =>
            m.role === "founder" ? (
              <div key={m.id} className="animate-fade-up flex justify-end">
                <p className="max-w-[85%] rounded-lg rounded-br-sm bg-ink-900 px-4 py-2.5 text-sm text-white dark:bg-ink-100 dark:text-ink-900">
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
                    {m.missing && <span className="text-xs text-ink-500 dark:text-ink-500">{m.missing}</span>}
                  </div>
                )}
                {m.isHelp ? (
                  /* An explanation, not a new question. Styled differently so it
                     is obvious the original question still stands. */
                  <div className="rounded-lg border border-ink-200 bg-white px-5 py-4 dark:border-ink-800 dark:bg-ink-950">
                    <span className="mb-2 block text-micro font-semibold uppercase text-ink-400">
                      What this question means
                    </span>
                    <p className="text-base leading-relaxed text-ink-800 dark:text-ink-200">{m.text}</p>
                  </div>
                ) : m.isFollowUp ? (
                  <div className="border-l-2 border-amber-500 pl-4">
                    <span className="mb-1.5 block text-micro font-semibold uppercase text-amber-700 dark:text-amber-500">
                      Following up
                    </span>
                    <p className="text-lg leading-relaxed text-ink-900 dark:text-ink-100">{m.text}</p>
                  </div>
                ) : (
                  <p className="text-lg leading-relaxed text-ink-900 dark:text-ink-100">{m.text}</p>
                )}

                {/* The backend has always sent these; the page was throwing them
                    away. Shown only on the question being answered — on older
                    questions they are noise, and the person has moved on. */}
                {m.id === lastAi?.id && (
                  <>
                    {m.hint && (
                      <p className="mt-2.5 text-sm leading-relaxed text-ink-500 dark:text-ink-500">
                        {m.hint}
                      </p>
                    )}

                    {/* Tap instead of typing. Typing a paragraph per question is
                        what makes people abandon the interview halfway. */}
                    {!done && !!m.options?.length && (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {m.options.map((o) => {
                          if (o === FREEFORM) {
                            return (
                              <button key={o} type="button" disabled={thinking}
                                onClick={() => { setShowText(true); inputRef.current?.focus(); }}
                                className="rounded-full border border-dashed border-ink-300 px-3.5 py-1.5 text-sm text-ink-500 transition-colors hover:border-ink-500 hover:text-ink-900 disabled:opacity-40 dark:border-ink-700 dark:hover:border-ink-500 dark:hover:text-ink-100">
                                {o}
                              </button>
                            );
                          }
                          // Alternatives, or the honest "not looked into it": one tap
                          // is the whole answer, so it sends straight away.
                          if (!m.multiSelect || o === CONCEDE) {
                            return (
                              <button key={o} type="button" disabled={thinking}
                                onClick={() => void send(o, true)}
                                className="rounded-full border border-ink-300 px-3.5 py-1.5 text-sm text-ink-700 transition-colors hover:border-ink-900 hover:bg-ink-900 hover:text-white disabled:opacity-40 dark:border-ink-700 dark:text-ink-300 dark:hover:border-ink-100 dark:hover:bg-ink-100 dark:hover:text-ink-900">
                                {o}
                              </button>
                            );
                          }
                          // Several can be true at once: tap to toggle, send below.
                          const on = picked.includes(o);
                          return (
                            <button key={o} type="button" disabled={thinking}
                              role="checkbox" aria-checked={on}
                              onClick={() => toggle(o)}
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition-colors disabled:opacity-40",
                                on
                                  ? "border-ink-900 bg-ink-900 text-white dark:border-ink-100 dark:bg-ink-100 dark:text-ink-900"
                                  : "border-ink-300 text-ink-700 hover:border-ink-900 dark:border-ink-700 dark:text-ink-300 dark:hover:border-ink-100",
                              )}>
                              {on && <Check size={13} strokeWidth={2.5} />}
                              {o}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {!done && !!m.options?.length && (
                      m.multiSelect ? (
                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          <p className="text-xs text-ink-400 dark:text-ink-600">
                            Tap everything that applies, then send. You can add your own detail below too.
                          </p>
                          {picked.length > 0 && (
                            <Button size="sm" onClick={() => void send()} disabled={thinking} loading={thinking}>
                              Send {picked.length === 1 ? "this" : `these ${picked.length}`}
                            </Button>
                          )}
                        </div>
                      ) : (
                        <p className="mt-2 text-xs text-ink-400 dark:text-ink-600">
                          Tap one, or add your own detail below. More detail gives a better report.
                        </p>
                      )
                    )}

                    <Terms defs={m.terms} />
                  </>
                )}
              </div>
            )
          )}

          {thinking && (
            <div className="flex gap-1.5" aria-label="Thinking">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-1.5 w-1.5 animate-pulse2 rounded-full bg-ink-400 dark:bg-ink-600"
                  style={{ animationDelay: `${i * 0.16}s` }} />
              ))}
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>

      {/* composer */}
      <div className="shrink-0 border-t border-ink-200 bg-ink-50 dark:border-ink-800 dark:bg-ink-950">
        <div className="mx-auto max-w-[760px] space-y-3 px-6 py-4">
          {error && <ErrorState body={error} onRetry={() => setError(null)} />}
          <VoiceBar
            phase={voice.phase} transcript={voice.transcript} error={voice.error}
            remaining={voice.countdownRemaining} total={voice.countdownTotal} level={voice.level}
            onCancel={voice.cancelCountdown} onStopListening={voice.stopListeningNow} onInterrupt={voice.interrupt}
          />

          {!done && canFinish && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-ink-200 bg-white px-4 py-3 dark:border-ink-800 dark:bg-ink-950">
              <p className="text-sm text-ink-600 dark:text-ink-400">
                Every area is covered — you can stop here. The next questions ask for
                specifics, which makes the report sharper.
              </p>
              <Button size="sm" variant="secondary" onClick={() => router.push("/analyzing")}>
                Generate report now
              </Button>
            </div>
          )}

          {done ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-ink-600 dark:text-ink-400">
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
                className="group flex w-full items-center gap-4 rounded-lg border border-ink-300 bg-white px-5 py-4 text-left transition-colors hover:border-ink-900 disabled:opacity-40 dark:border-ink-700 dark:bg-ink-950 dark:hover:border-ink-300"
              >
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-ink-900 text-white transition-transform group-hover:scale-105 dark:bg-ink-100 dark:text-ink-900">
                  <Mic size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-medium text-ink-900 dark:text-ink-50">
                    Answer out loud
                  </span>
                  <span className="mt-0.5 block text-sm text-ink-500 dark:text-ink-400">
                    Each question is read aloud and it listens for your answer. Usually faster than typing.
                  </span>
                </span>
              </button>
              <button
                onClick={() => setShowText(true)}
                className="mt-3 inline-flex items-center gap-1.5 text-sm text-ink-500 underline underline-offset-4 hover:text-ink-900 dark:hover:text-ink-200"
              >
                <Keyboard size={13} /> I&rsquo;d rather type
              </button>
            </div>
          ) : (
            <>
              <Textarea
                ref={inputRef}
                rows={3} value={draft} onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send(); }}
                placeholder="Answer in your own words. If you are not sure or have not looked into it yet, saying so is a useful answer."
                disabled={thinking || messages.length === 0}
                aria-label="Your answer"
              />
              <div className="flex items-center justify-between gap-3">
                {!voice.enabled && voice.supported ? (
                  <button
                    onClick={() => void voice.toggle()}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-700 underline underline-offset-4 hover:text-ink-900 dark:text-ink-300 dark:hover:text-ink-100"
                  >
                    <Mic size={13} /> Switch to voice
                  </button>
                ) : (
                  <span className="hidden items-center gap-1 text-xs text-ink-400 sm:flex">
                    <CornerDownLeft size={11} /> Cmd + Enter to send
                  </span>
                )}
                <Button onClick={() => send()} disabled={(!draft.trim() && picked.length === 0) || thinking} loading={thinking} className="ml-auto">
                  {picked.length > 0 && draft.trim() ? "Send with selected" : "Send"}
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
