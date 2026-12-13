"use client";
import { Check, CornerDownLeft, Keyboard, Mic, MicOff, Redo2, Undo2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { VoiceBar } from "@/components/VoiceBar";
import { HelpPanel, Terms } from "@/components/Term";
import { SettingsPanel, SettingsTrigger, useAiChoice } from "@/components/SettingsPanel";
import { Button, ErrorState, Logo, Progress, Skeleton, Textarea, cn } from "@/components/ui";
import { ApiError, api, loadSession, memoryApi, saveSession } from "@/lib/api";
import { workspaceScope } from "@/lib/workspace-storage";
import { badgeFor, describeChoice } from "@/lib/ai";
import { useVoice } from "@/lib/useVoice";
import { loadInterviewPreferences, type InterviewArchetype } from "@/lib/interview-preferences";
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

/** Everything one answer changes. The server keeps no session state, so
    putting these back is the whole of undo. */
interface Snapshot {
  messages: Message[];
  checklist: AreaState[];
  transcript: Turn[];
  helpCount: number;
  canFinish: boolean;
  done: boolean;
}

/** One answer: how things stood before it and after it, and what was said. */
interface Step { before: Snapshot; after: Snapshot; answer: string; tapped: boolean }

const HISTORY_BTN =
  "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-ink-600 transition-colors " +
  "hover:bg-ink-200/60 hover:text-ink-950 disabled:pointer-events-none disabled:opacity-35 " +
  "dark:text-ink-400 dark:hover:bg-ink-900 dark:hover:text-ink-100";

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
  const [archetype, setArchetype] = useState<InterviewArchetype>("seed_vc");
  const [messages, setMessages] = useState<Message[]>([]);
  const [checklist, setChecklist] = useState<AreaState[]>([]);
  const [transcript, setTranscript] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [startAttempt, setStartAttempt] = useState(0);
  const failedAnswer = useRef<{ text: string; tapped: boolean } | null>(null);
  const sending = useRef(false);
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
  const [commitmentError, setCommitmentError] = useState("");
  const [pendingCommitments, setPendingCommitments] = useState<string[]>([]);
  const pendingCommitmentIds = useRef(new Set<string>());
  /** The model chosen in Settings → AI model, if any. Shown so a test run is
      never mistaken for the default setup, and kept current as it changes. */
  const ai = useAiChoice();
  const aiBadge = badgeFor(ai);
  /** Settings open over the interview: leaving this page would restart it. */
  const [settingsOpen, setSettingsOpen] = useState(false);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  /** Answers that can be taken back (newest last), and answers taken back that
      can be put back. Answering again after an undo starts a fresh branch. */
  const [past, setPast] = useState<Step[]>([]);
  const [future, setFuture] = useState<Step[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const started = useRef(false);
  const ownerScope = useRef<string | null>(null);
  /** Spoken words land in the answer box, after anything already there. They
      are never sent for the founder: they check them and press Enter. */
  const voice = useVoice((t) => setDraft((d) => (d.trim() ? `${d.trimEnd()} ${t}` : t)));
  /** Touch screens: Enter makes a new line, as their keyboards expect. */
  const coarse = useRef(false);
  useEffect(() => { coarse.current = window.matchMedia("(pointer: coarse)").matches; }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    ownerScope.current = workspaceScope();
    const s = loadSession();
    if (!s.profile) { router.push("/onboarding"); return; }
    setProfile(s.profile);
    const d: Depth = s.depth ?? "full";
    setDepth(d);
    const preferences = loadInterviewPreferences();
    const selected = s.archetype ?? (s.transcript?.length ? "seed_vc" : preferences.archetype);
    setArchetype(selected);
    setShowText(!(s.voiceFirst ?? preferences.voiceFirst));
    if (s.transcript?.length && s.checklist?.length && !s.report && !s.quick) {
      const saved = s.interviewState;
      const recovered: Message[] = s.transcript.flatMap((turn, i) => [
        { id: `restored-q${i}`, role: "ai" as const, text: turn.question, area: turn.area },
        ...(turn.answer ? [{ id: `restored-a${i}`, role: "founder" as const, text: turn.answer }] : []),
      ]);
      setMessages(saved?.messages?.length ? saved.messages : recovered);
      setTranscript(s.transcript);
      setChecklist(s.checklist);
      setHelpCount(saved?.helpCount ?? 0);
      setCanFinish(saved?.canFinish ?? false);
      setDone(saved?.done ?? Boolean(s.transcript.at(-1)?.answer));
      setRemembered(saved?.remembered ?? "");
      setBriefing(saved?.briefing ?? "");
      setOpenCommitments(saved?.openCommitments ?? []);
      return;
    }
    setError(null);
    api.startInterview(s.profile, d, selected, s.startupId)
      .then((res) => {
        if (ownerScope.current !== workspaceScope()) { router.replace("/dashboard"); return; }
        setMessages([res.reply]);
        setChecklist(res.checklist);
        setTranscript([{ area: res.reply.area, question: res.reply.text }]);
        setRemembered(res.remembered ?? "");
        setOpenCommitments(res.openCommitments ?? []);
        // The machine-readable briefing rides along with every turn, because the
        // server keeps no session state.
        const nextBriefing = (res.checklist ?? []).filter(c => c.known).map(c => `- ${c.label}: ${c.known}`).join("\n");
        setBriefing(nextBriefing);
        try {
          saveSession({ archetype: selected, transcript: [{ area: res.reply.area, question: res.reply.text }], checklist: res.checklist,
            interviewState: { messages: [res.reply], helpCount: 0, canFinish: false, done: false,
              briefing: nextBriefing, remembered: res.remembered ?? "", openCommitments: res.openCommitments ?? [] } });
        } catch { /* The question remains usable in this tab. */ }
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : String(e)));
  }, [router, startAttempt]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, thinking]);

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

  // Heard and waiting: put the cursor in the box, at the end, so a fix or a
  // plain Enter is one keystroke away. Not on phones, where focusing would
  // throw the keyboard over the question.
  useEffect(() => {
    if (voice.phase !== "review" || coarse.current) return;
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [voice.phase]);

  /** Voice mode on: the current question is read aloud straight away. */
  async function startVoice() {
    spokenFor.current = null;
    await voice.toggle();
  }

  /** Back to typing. Anything already heard stays in the box. */
  function stopVoice() {
    if (voice.enabled) void voice.toggle();
    spokenFor.current = null;
    setShowText(true);
  }

  /** "Last time you said you would speak to ten students. Did you?" — the
      question no chatbot can ask. Optimistic: the answer matters more than the
      write succeeding. */
  async function resolve(id: string, status: "done" | "abandoned") {
    if (pendingCommitmentIds.current.has(id)) return;
    pendingCommitmentIds.current.add(id);
    setPendingCommitments(ids => [...ids, id]);
    setCommitmentError("");
    try {
      await memoryApi.setCommitment(id, status);
      if (ownerScope.current !== workspaceScope()) return;
      setOpenCommitments(cs => cs.filter(c => c.id !== id));
      const saved = loadSession();
      if (saved.interviewState) {
        try { saveSession({ interviewState: { ...saved.interviewState, openCommitments: saved.interviewState.openCommitments.filter(c => c.id !== id) } }); } catch {}
      }
    } catch {
      setCommitmentError("Could not save that commitment update. Your commitment is still listed; please retry.");
    } finally {
      pendingCommitmentIds.current.delete(id);
      setPendingCommitments(ids => ids.filter(x => x !== id));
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
    // Words still being heard count too: Enter mid-sentence sends what is shown.
    const heard = voice.phase === "listening" ? voice.transcript.trim() : "";
    const typed = [draft.trim(), heard].filter(Boolean).join(" ");
    const text = (override !== undefined
      ? override
      : [...picked, typed].filter(Boolean).join(JOIN)).trim();
    const onlyTapped = tapped || (override === undefined && picked.length > 0 && !typed);
    if (!text || thinking || sending.current || done || !profile) return;
    if (ownerScope.current !== workspaceScope()) { router.replace("/dashboard"); return; }
    sending.current = true;
    failedAnswer.current = null;
    if (voice.enabled) voice.hold();
    const before: Snapshot = { messages, checklist, transcript, helpCount, canFinish, done };
    const mine: Message = { id: `f${transcript.length}`, role: "founder", text };
    setDraft(""); setPicked([]); setError(null);
    setMessages([...messages, mine]);
    setThinking(true);
    try {
      const res = await api.submitAnswer({
        profile, depth, archetype, checklist, transcript, answer: text, helpCount,
        tapped: onlyTapped, remembered: briefing,
      });

      if (ownerScope.current !== workspaceScope()) { router.replace("/dashboard"); return; }
      let after: Snapshot;
      if (res.reply.isHelp) {
        // They asked us to explain. Show the reply, leave the question standing:
        // the transcript and checklist are untouched, so a request for help can
        // never be read back as an answer when the report is built.
        after = { ...before, messages: [...messages, mine, res.reply], helpCount: helpCount + 1 };
      } else {
        const closed: Turn[] = transcript.map((t, i) =>
          i === transcript.length - 1 ? { ...t, answer: text, verdict: res.reply.verdict } : t
        );
        const next = res.done ? closed : [...closed, { area: res.reply.area, question: res.reply.text }];
        after = {
          messages: [...messages, mine, res.reply], checklist: res.checklist, transcript: next,
          helpCount: 0, canFinish: Boolean(res.canFinish), done: Boolean(res.done),
        };
        saveSession({ profile, depth, archetype, transcript: next, checklist: res.checklist,
          interviewState: { messages: after.messages, helpCount: after.helpCount, canFinish: after.canFinish,
            done: after.done, briefing, remembered, openCommitments } });
      }
      setMessages(after.messages); setChecklist(after.checklist); setTranscript(after.transcript);
      setHelpCount(after.helpCount); setCanFinish(after.canFinish);
      setPast((p) => [...p, { before, after, answer: text, tapped: onlyTapped }]);
      setFuture([]);
      // The next question is read aloud by the effect that watches the last
      // question, so it is never read twice.
      if (after.done) { setDone(true); if (voice.enabled) void voice.toggle(); }
    } catch (e) {
      failedAnswer.current = { text, tapped: onlyTapped };
      setError(e instanceof ApiError ? e.message : String(e));
      setDraft(text);
      setShowText(true);
      setMessages((m) => m.slice(0, -1));
      // Back to the answer, ready to send again, rather than stuck waiting.
      if (voice.enabled) voice.pause();
    } finally { sending.current = false; setThinking(false); }
  }

  function retryInterview() {
    if (thinking || sending.current) return;
    if (!messages.length) {
      setError(null);
      started.current = false;
      setStartAttempt(n => n + 1);
      return;
    }
    const failed = failedAnswer.current;
    if (failed) void send(draft.trim() || failed.text, draft.trim() === failed.text && failed.tapped);
    else setError(null);
  }

  /** Put the interview back exactly as a snapshot had it. */
  function restore(s: Snapshot) {
    if (ownerScope.current !== workspaceScope()) { router.replace("/dashboard"); return; }
    setMessages(s.messages); setChecklist(s.checklist); setTranscript(s.transcript);
    setHelpCount(s.helpCount); setCanFinish(s.canFinish); setDone(s.done);
    setPicked([]); setError(null);
    // The report is built from the saved session, so it must match the screen.
    if (profile) saveSession({ profile, depth, archetype, transcript: s.transcript, checklist: s.checklist,
      interviewState: { messages: s.messages, helpCount: s.helpCount, canFinish: s.canFinish,
        done: s.done, briefing, remembered, openCommitments } });
    // A countdown to auto-send belongs to the question being left. The voice loop
    // asks whichever question is now last on its own.
    if (voice.enabled) voice.reset();
  }

  /** Take back the last answer and return to the question it answered. */
  function undo() {
    const step = past[past.length - 1];
    if (!step || thinking) return;
    setPast(past.slice(0, -1));
    setFuture([...future, step]);
    restore(step.before);
    // A typed answer comes back into the box to be fixed. A tapped one does not:
    // the options are right there, and the wrong one should not be pre-filled.
    setDraft(step.tapped ? "" : step.answer);
    if (!step.tapped) setShowText(true);
  }

  /** Put back the answer that was just taken back. */
  function redo() {
    const step = future[future.length - 1];
    if (!step || thinking) return;
    setFuture(future.slice(0, -1));
    setPast([...past, step]);
    restore(step.after);
    setDraft("");
  }

  // Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z (or Ctrl+Y), except inside a text box,
  // where those keys already undo typing.
  // Enter sends a heard answer even when the cursor is not in the box.
  const historyRef = useRef({ undo, redo, enter: () => {} });
  historyRef.current = {
    undo, redo,
    enter: () => { if (voice.phase === "review" && draft.trim() && !thinking) void send(); },
  };
  useEffect(() => {
    if (settingsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const inField = !!el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT"
        || el.tagName === "SELECT" || el.tagName === "BUTTON" || el.isContentEditable);
      if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && !inField) {
        historyRef.current.enter();
        return;
      }
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      if (inField && el!.tagName !== "BUTTON") return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); historyRef.current.undo(); }
      else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); historyRef.current.redo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [settingsOpen]);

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
              <button type="button" onClick={() => setSettingsOpen(true)}
                title={`Model chosen in Settings: ${describeChoice(ai) ?? aiBadge}`}
                className="hidden h-6 items-center gap-1.5 rounded-full bg-accent-500/10 px-2.5 font-mono text-mono-sm uppercase text-accent-700 transition-colors hover:bg-accent-500/15 sm:inline-flex dark:text-accent-400">
                <span className="h-1.5 w-1.5 rounded-full bg-accent-500" aria-hidden="true" />
                {aiBadge}
              </button>
            )}
            <HelpPanel />
            <SettingsTrigger onClick={() => setSettingsOpen(true)} />
            <ThemeToggle />
            <button onClick={() => router.push("/dashboard")} aria-label="Leave interview"
              className="grid h-7 w-7 place-items-center rounded text-ink-400 hover:bg-ink-100 hover:text-ink-900 dark:hover:bg-ink-900 dark:hover:text-ink-100">
              <X size={15} />
            </button>
          </div>
        </div>
        <div className="mx-auto max-w-[760px] px-6 pb-3">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="text-ink-500 dark:text-ink-400">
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

              {commitmentError && <p role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-400">{commitmentError}</p>}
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
                            disabled={pendingCommitments.includes(c.id)}
                            onClick={() => void resolve(c.id, "done")}
                            className="rounded-full border border-ink-300 px-2.5 py-1 text-xs text-ink-700 transition-colors hover:border-emerald-600 hover:text-emerald-700 dark:border-ink-700 dark:text-ink-300">
                            I did it
                          </button>
                          <button
                            disabled={pendingCommitments.includes(c.id)}
                            onClick={() => void resolve(c.id, "abandoned")}
                            className="rounded-full border border-ink-300 px-2.5 py-1 text-xs text-ink-500 dark:text-ink-400 transition-colors hover:border-ink-500 dark:border-ink-700">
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
                    {m.missing && <span className="text-xs text-ink-500 dark:text-ink-400">{m.missing}</span>}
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
                      <p className="mt-2.5 text-sm leading-relaxed text-ink-500 dark:text-ink-400">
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
                                className="rounded-full border border-dashed border-ink-300 px-3.5 py-1.5 text-sm text-ink-500 dark:text-ink-400 transition-colors hover:border-ink-500 hover:text-ink-900 disabled:opacity-40 dark:border-ink-700 dark:hover:border-ink-500 dark:hover:text-ink-100">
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
                          <p className="text-xs text-ink-400 dark:text-ink-400">
                            Tap everything that applies, then send. You can add your own detail below too.
                          </p>
                          {picked.length > 0 && (
                            <Button size="sm" onClick={() => void send()} disabled={thinking} loading={thinking}>
                              Send {picked.length === 1 ? "this" : `these ${picked.length}`}
                            </Button>
                          )}
                        </div>
                      ) : (
                        <p className="mt-2 text-xs text-ink-400 dark:text-ink-400">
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
          {(past.length > 0 || future.length > 0) && (
            <div className="-ml-2.5 flex flex-wrap items-center gap-x-1 gap-y-1">
              <button type="button" onClick={undo} disabled={!past.length || thinking}
                aria-label="Undo your last answer" title="Take back your last answer and go back to that question (Ctrl+Z)"
                className={HISTORY_BTN}>
                <Undo2 size={13} aria-hidden="true" /> Undo
              </button>
              <button type="button" onClick={redo} disabled={!future.length || thinking}
                aria-label="Redo the answer you took back" title="Put back the answer you took back (Ctrl+Shift+Z)"
                className={HISTORY_BTN}>
                <Redo2 size={13} aria-hidden="true" /> Redo
              </button>
              {future.length > 0 && !thinking && (
                <span className="ml-1 text-xs text-ink-400 dark:text-ink-400">
                  Answer again, or redo to keep what you had.
                </span>
              )}
            </div>
          )}
          {error && <ErrorState body={error} onRetry={retryInterview} />}
          <VoiceBar
            phase={voice.phase} error={voice.error} level={voice.level}
            onStopListening={voice.finish} onInterrupt={voice.interrupt}
            onListen={() => (voice.enabled ? voice.listen() : void startVoice())}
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
                onClick={() => void startVoice()}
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
                className="mt-3 inline-flex items-center gap-1.5 text-sm text-ink-500 dark:text-ink-400 underline underline-offset-4 hover:text-ink-900 dark:hover:text-ink-200"
              >
                <Keyboard size={13} /> I&rsquo;d rather type
              </button>
            </div>
          ) : (
            <>
              <Textarea
                ref={inputRef}
                rows={3}
                // While listening, the words appear here as they are heard.
                value={voice.phase === "listening" && voice.transcript
                  ? (draft.trim() ? `${draft.trimEnd()} ${voice.transcript}` : voice.transcript)
                  : draft}
                onChange={(e) => {
                  // Typing mid-sentence takes over from the mic; nothing is lost.
                  if (voice.phase === "listening") voice.pause();
                  setDraft(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
                  if (coarse.current && !(e.metaKey || e.ctrlKey)) return;
                  e.preventDefault();
                  void send();
                }}
                placeholder={voice.enabled
                  ? "Speak, or type here. Your answer waits here until you press Enter."
                  : "Answer in your own words. If you are not sure or have not looked into it yet, saying so is a useful answer."}
                disabled={thinking || messages.length === 0}
                aria-label="Your answer"
              />
              <div className="flex items-center justify-between gap-3">
                {voice.enabled ? (
                  /* In place of the big "Answer out loud" button: the way back out. */
                  <button
                    onClick={stopVoice}
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-ink-300 bg-white px-4 text-sm font-medium text-ink-800 transition-colors hover:border-ink-900 hover:text-ink-950 dark:border-ink-700 dark:bg-ink-950 dark:text-ink-200 dark:hover:border-ink-300"
                  >
                    <MicOff size={15} /> Stop voice mode
                  </button>
                ) : voice.supported ? (
                  <button
                    onClick={() => void startVoice()}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-700 underline underline-offset-4 hover:text-ink-900 dark:text-ink-300 dark:hover:text-ink-100"
                  >
                    <Mic size={13} /> Switch to voice
                  </button>
                ) : <span />}
                <span className="ml-auto hidden items-center gap-1 text-xs text-ink-400 md:flex">
                  <CornerDownLeft size={11} /> Enter to send &middot; Shift + Enter for a new line
                </span>
                <Button onClick={() => send()}
                  disabled={(!draft.trim() && picked.length === 0 && !(voice.phase === "listening" && voice.transcript.trim())) || thinking}
                  loading={thinking}>
                  {picked.length > 0 && draft.trim() ? "Send with selected" : "Send"}
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
      <SettingsPanel open={settingsOpen} onClose={closeSettings} />
    </div>
  );
}
