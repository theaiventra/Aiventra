"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { MicAnalyser } from "./audio";
import { forSpeech, getEngine, type ListenHandle } from "./voice";

export type PitchState = "idle" | "investor-speaking" | "listening" | "thinking";

/** How long the signal must stay quiet before the turn is handed back. */
const END_OF_SPEECH_MS = 1100;
/** Sustained speech while the investor talks triggers automatic barge-in. */
const BARGE_IN_MS = 320;
/** Ignore transcripts shorter than this — usually a cough or a stray word. */
const MIN_ANSWER_CHARS = 2;
/** How often the watchdog checks that the loop is still alive. */
const WATCHDOG_MS = 700;
/** Confirmed-idle this long while active means something stalled. */
const STALL_MS = 2500;

/**
 * Turn-taking driven by the audio signal rather than transcript timing.
 *
 * The loop: investor speaks -> mic opens -> you talk -> the signal goes quiet
 * for END_OF_SPEECH_MS -> your answer is sent. Speaking over the investor cuts
 * them off, exactly as it would in a real meeting.
 */
export function usePitch(onAnswer: (text: string) => void) {
  const [state, setState] = useState<PitchState>("idle");
  const [transcript, setTranscript] = useState("");
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState(true);
  const [muted, setMuted] = useState(false);

  const engine = useRef(getEngine());
  const mic = useRef<MicAnalyser | null>(null);
  const handle = useRef<ListenHandle | null>(null);
  const endTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const bargeSince = useRef<number>(0);

  const latest = useRef("");
  const active = useRef(false);
  const mutedRef = useRef(false);
  const stateRef = useRef<PitchState>("idle");
  const onAnswerRef = useRef(onAnswer);
  const watchdog = useRef<ReturnType<typeof setInterval> | null>(null);
  const stateSince = useRef<number>(0);
  const micLive = useRef(false);

  useEffect(() => { onAnswerRef.current = onAnswer; }, [onAnswer]);
  useEffect(() => { mutedRef.current = muted; }, [muted]);
  const setPhase = (s: PitchState) => {
    stateRef.current = s;
    stateSince.current = performance.now();
    setState(s);
  };

  useEffect(() => {
    const e = engine.current;
    setSupported(e.isSupported());
    e.primeVoices();
  }, []);

  /** Set after listen() is defined; the watchdog calls through it. */
  const listenRef = useRef<() => void>(() => {});

  const startWatchdog = useCallback(() => {
    if (watchdog.current) clearInterval(watchdog.current);
    watchdog.current = setInterval(() => {
      if (!active.current || mutedRef.current) return;
      const st = stateRef.current;
      const held = performance.now() - stateSince.current;

      // Idle while the session is live means the loop dropped a turn. Recover.
      if (st === "idle" && held > STALL_MS) {
        listenRef.current();
        return;
      }
      // We think we are listening but the browser never confirmed the mic.
      if (st === "listening" && !micLive.current && held > STALL_MS) {
        listenRef.current();
      }
    }, WATCHDOG_MS);
  }, []);

  const clearEndTimer = () => {
    if (endTimer.current) { clearInterval(endTimer.current); endTimer.current = null; }
  };

  const stopListening = useCallback((emitFinal: boolean) => {
    clearEndTimer();
    const h = handle.current;
    handle.current = null;
    if (emitFinal) h?.stop(); else h?.abort();
  }, []);

  const submit = useCallback(() => {
    clearEndTimer();
    const text = latest.current.trim();
    latest.current = "";
    stopListening(false);
    setTranscript("");
    if (text.length < MIN_ANSWER_CHARS) { setPhase("idle"); return; }
    setPhase("thinking");
    onAnswerRef.current(text);
  }, [stopListening]);

  const listen = useCallback(() => {
    if (!active.current || mutedRef.current) { setPhase("idle"); return; }
    latest.current = "";
    setTranscript("");
    setPhase("listening");
    mic.current?.markVoiceNow();   // grace period before silence can end the turn

    micLive.current = false;
    handle.current = engine.current.listen({
      onStart: () => { micLive.current = true; },
      onPartial: (t) => { latest.current = t; setTranscript(t); },
      onFinal: (t) => { if (t) latest.current = t; },
      onError: (e) => { setError(e); setPhase("idle"); },
      onEnd: () => { micLive.current = false; },
    });

    // end-of-speech is decided by the microphone, not by the transcript
    clearEndTimer();
    endTimer.current = setInterval(() => {
      if (stateRef.current !== "listening") return;
      const quietFor = mic.current?.silenceFor() ?? 0;
      if (quietFor > END_OF_SPEECH_MS && latest.current.trim().length >= MIN_ANSWER_CHARS) {
        submit();
      }
    }, 120);
  }, [submit]);

  const say = useCallback((text: string, opts?: { thenListen?: boolean }) => {
    if (!active.current) return;
    stopListening(false);
    setPhase("investor-speaking");
    bargeSince.current = 0;
    engine.current.speak(forSpeech(text), {
      onEnd: () => {
        if (!active.current) { setPhase("idle"); return; }
        if (opts?.thenListen === false) { setPhase("idle"); return; }
        listen();
      },
    });
  }, [listen, stopListening]);

  const interrupt = useCallback(() => {
    engine.current.stopSpeaking();
    listen();
  }, [listen]);

  /** Opens the mic. Must be called from a click — browsers gate AudioContext. */
  const start = useCallback(async () => {
    setError(null);
    active.current = true;
    if (!mic.current) {
      const m = new MicAnalyser({ hangoverMs: 650 });
      m.onLevels = ({ level, speaking }) => {
        setLevel(level);
        // barge-in: sustained speech while the investor is talking cuts them off
        if (stateRef.current === "investor-speaking" && speaking && !mutedRef.current) {
          if (!bargeSince.current) bargeSince.current = performance.now();
          else if (performance.now() - bargeSince.current > BARGE_IN_MS) {
            bargeSince.current = 0;
            engine.current.stopSpeaking();
            listen();
          }
        } else if (stateRef.current !== "investor-speaking") {
          bargeSince.current = 0;
        }
      };
      mic.current = m;
    }
    try {
      await mic.current.start();
    } catch {
      setError("Microphone blocked. Allow it from the icon in the address bar, then reload.");
      active.current = false;
      throw new Error("mic-denied");
    }
    startWatchdog();
  }, [listen, startWatchdog]);

  const stopAll = useCallback(() => {
    active.current = false;
    if (watchdog.current) { clearInterval(watchdog.current); watchdog.current = null; }
    clearEndTimer();
    stopListening(false);
    engine.current.stopSpeaking();
    mic.current?.stop();
    mic.current = null;
    setLevel(0);
    setPhase("idle");
  }, [stopListening]);

  const toggleMute = useCallback(() => {
    setMuted((m) => {
      const next = !m;
      mutedRef.current = next;
      if (next) { clearEndTimer(); stopListening(false); setPhase("idle"); }
      else if (active.current && stateRef.current === "idle") listen();
      return next;
    });
  }, [listen, stopListening]);

  useEffect(() => { listenRef.current = listen; }, [listen]);
  useEffect(() => stopAll, [stopAll]);

  return {
    state, transcript, level, error, supported, muted,
    start, say, listen, interrupt, submitNow: submit, stopAll, toggleMute,
  };
}
