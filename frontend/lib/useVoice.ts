"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { MicAnalyser } from "./audio";
import { forSpeech, getEngine, type ListenHandle } from "./voice";

export type VoicePhase = "off" | "speaking" | "listening" | "countdown" | "error";

const COUNTDOWN_MS = 2500;
const TICK_MS = 100;
const END_OF_SPEECH_MS = 1200;
const WATCHDOG_MS = 700;
const STALL_MS = 2500;

/**
 * Interview voice loop: speak question -> listen -> silence -> short countdown
 * -> auto-send. The countdown is cancellable so a misheard answer never reaches
 * the evaluator unnoticed, which matters more here than in the pitch room.
 *
 * End-of-speech comes from the microphone signal, not from transcript timing.
 */
export function useVoice(onSend: (text: string) => void) {
  const [enabled, setEnabled] = useState(false);
  const [phase, setPhase] = useState<VoicePhase>("off");
  const [transcript, setTranscript] = useState("");
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [supported, setSupported] = useState(true);

  const engine = useRef(getEngine());
  const mic = useRef<MicAnalyser | null>(null);
  const handle = useRef<ListenHandle | null>(null);
  const countdown = useRef<ReturnType<typeof setInterval> | null>(null);
  const watcher = useRef<ReturnType<typeof setInterval> | null>(null);
  const latest = useRef("");
  const enabledRef = useRef(false);
  const phaseRef = useRef<VoicePhase>("off");
  const onSendRef = useRef(onSend);
  const watchdog = useRef<ReturnType<typeof setInterval> | null>(null);
  const phaseSince = useRef(0);
  const micLive = useRef(false);
  const listenRef = useRef<() => void>(() => {});

  useEffect(() => { onSendRef.current = onSend; }, [onSend]);
  useEffect(() => { enabledRef.current = enabled; }, [enabled]);
  const go = (p: VoicePhase) => {
    phaseRef.current = p;
    phaseSince.current = performance.now();
    setPhase(p);
  };

  useEffect(() => {
    const e = engine.current;
    setSupported(e.isSupported());
    e.primeVoices();
  }, []);

  const clearTimers = () => {
    if (countdown.current) { clearInterval(countdown.current); countdown.current = null; }
    if (watcher.current) { clearInterval(watcher.current); watcher.current = null; }
  };

  const stopListening = useCallback((emitFinal: boolean) => {
    const h = handle.current;
    handle.current = null;
    if (emitFinal) h?.stop(); else h?.abort();
  }, []);

  const stopAll = useCallback(() => {
    clearTimers();
    stopListening(false);
    engine.current.stopSpeaking();
    mic.current?.stop();
    mic.current = null;
    setRemaining(0);
    setLevel(0);
  }, [stopListening]);

  const cancelCountdown = useCallback(() => {
    clearTimers();
    setRemaining(0);
    go("off");
  }, []);

  const startCountdown = useCallback((text: string) => {
    stopListening(false);
    go("countdown");
    setRemaining(COUNTDOWN_MS);
    clearTimers();
    countdown.current = setInterval(() => {
      setRemaining((r) => {
        const next = r - TICK_MS;
        if (next <= 0) {
          clearTimers();
          go("off");
          setTranscript("");
          latest.current = "";
          onSendRef.current(text);
          return 0;
        }
        return next;
      });
    }, TICK_MS);
  }, [stopListening]);

  const listen = useCallback(() => {
    if (!enabledRef.current) return;
    latest.current = "";
    setTranscript("");
    setError(null);
    go("listening");
    mic.current?.markVoiceNow();

    micLive.current = false;
    handle.current = engine.current.listen({
      onStart: () => { micLive.current = true; },
      onPartial: (t) => { latest.current = t; setTranscript(t); },
      onFinal: (t) => { if (t) latest.current = t; },
      onError: (e) => { setError(e); go("error"); },
      onEnd: () => { micLive.current = false; },
    });

    clearTimers();
    watcher.current = setInterval(() => {
      if (phaseRef.current !== "listening") return;
      const quiet = mic.current?.silenceFor() ?? 0;
      if (quiet > END_OF_SPEECH_MS && latest.current.trim().length > 1) {
        startCountdown(latest.current.trim());
      }
    }, 120);
  }, [startCountdown]);

  const ask = useCallback((text: string) => {
    if (!enabledRef.current) return;
    clearTimers();
    stopListening(false);
    go("speaking");
    engine.current.speak(forSpeech(text), {
      onEnd: () => {
        if (!enabledRef.current) { go("off"); return; }
        listen();
      },
    });
  }, [listen, stopListening]);

  const interrupt = useCallback(() => {
    engine.current.stopSpeaking();
    listen();
  }, [listen]);

  const startWatchdog = useCallback(() => {
    if (watchdog.current) clearInterval(watchdog.current);
    watchdog.current = setInterval(() => {
      if (!enabledRef.current) return;
      const p = phaseRef.current;
      const held = performance.now() - phaseSince.current;
      // "off" while voice is enabled means the loop dropped a turn — recover.
      if (p === "off" && held > STALL_MS) { listenRef.current(); return; }
      if (p === "listening" && !micLive.current && held > STALL_MS) listenRef.current();
    }, WATCHDOG_MS);
  }, []);

  const toggle = useCallback(async () => {
    if (enabledRef.current) {
      enabledRef.current = false;
      setEnabled(false);
      if (watchdog.current) { clearInterval(watchdog.current); watchdog.current = null; }
      stopAll();
      go("off");
      setTranscript("");
      return;
    }
    if (!mic.current) {
      const m = new MicAnalyser({ hangoverMs: 700 });
      m.onLevels = ({ level }) => setLevel(level);
      mic.current = m;
    }
    try {
      await mic.current.start();
    } catch {
      setError("Microphone blocked. Allow it from the icon in the address bar, then reload.");
      go("error");
      return;
    }
    enabledRef.current = true;
    setEnabled(true);
    startWatchdog();
  }, [stopAll, startWatchdog]);

  const stopListeningNow = useCallback(() => {
    const t = latest.current.trim();
    if (t.length > 1) startCountdown(t);
    else { stopListening(false); go("off"); }
  }, [startCountdown, stopListening]);

  useEffect(() => { listenRef.current = listen; }, [listen]);
  useEffect(() => {
    return () => {
      if (watchdog.current) clearInterval(watchdog.current);
      stopAll();
    };
  }, [stopAll]);

  return {
    enabled, supported, phase, transcript, level, error,
    countdownRemaining: remaining, countdownTotal: COUNTDOWN_MS,
    toggle, ask, interrupt, cancelCountdown, stopListeningNow, stopAll, setTranscript,
  };
}
