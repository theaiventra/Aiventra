"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { MicAnalyser } from "./audio";
import { forSpeech, getEngine, type ListenHandle } from "./voice";

/**
 * off       voice on, between turns (the watchdog resumes listening)
 * speaking  the question is being read aloud
 * listening the mic is open; words appear in the answer box as they are heard
 * review    they stopped talking; the words sit in the answer box to be checked,
 *           edited and sent by the founder — nothing is ever sent for them
 * waiting   the answer was sent and the next question is on its way
 * error     the mic or the browser's recognition failed
 */
export type VoicePhase = "off" | "speaking" | "listening" | "review" | "waiting" | "error";

/** A pause this long ends the recording. Generous on purpose: people stop to
    think mid-answer, and anything cut short can be added with "Speak more". */
const END_OF_SPEECH_MS = 2000;
const WATCHDOG_MS = 700;
const STALL_MS = 2500;

/**
 * Interview voice loop: read the question -> listen -> pause -> the words go
 * into the answer box -> the founder checks them and presses Enter.
 *
 * There used to be a countdown that sent the answer by itself after a pause.
 * It was too quick to catch a misheard word, and a misheard answer is what the
 * evaluator then grades. Now a person always presses send.
 *
 * End-of-speech comes from the microphone signal, not from transcript timing.
 */
export function useVoice(onHeard: (text: string) => void) {
  const [enabled, setEnabled] = useState(false);
  const [phase, setPhase] = useState<VoicePhase>("off");
  const [transcript, setTranscript] = useState("");
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState(true);

  const engine = useRef(getEngine());
  const mic = useRef<MicAnalyser | null>(null);
  const handle = useRef<ListenHandle | null>(null);
  const watcher = useRef<ReturnType<typeof setInterval> | null>(null);
  const latest = useRef("");
  const enabledRef = useRef(false);
  const phaseRef = useRef<VoicePhase>("off");
  const onHeardRef = useRef(onHeard);
  const watchdog = useRef<ReturnType<typeof setInterval> | null>(null);
  const phaseSince = useRef(0);
  const micLive = useRef(false);
  const listenRef = useRef<() => void>(() => {});

  useEffect(() => { onHeardRef.current = onHeard; }, [onHeard]);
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

  const clearWatcher = () => {
    if (watcher.current) { clearInterval(watcher.current); watcher.current = null; }
  };

  const stopListening = useCallback(() => {
    const h = handle.current;
    handle.current = null;
    h?.abort();
  }, []);

  /** Close the mic and hand what was heard to the answer box. */
  const finish = useCallback(() => {
    clearWatcher();
    stopListening();
    const t = latest.current.trim();
    latest.current = "";
    setTranscript("");
    if (t.length > 1) onHeardRef.current(t);
    go("review");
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
      onFinal: (t) => { if (t) { latest.current = t; setTranscript(t); } },
      onError: (e) => { setError(e); go("error"); },
      onEnd: () => { micLive.current = false; },
    });

    clearWatcher();
    watcher.current = setInterval(() => {
      if (phaseRef.current !== "listening") return;
      const quiet = mic.current?.silenceFor() ?? 0;
      if (quiet > END_OF_SPEECH_MS && latest.current.trim().length > 1) finish();
    }, 120);
  }, [finish]);

  /** Read a question aloud, then listen for the answer. */
  const ask = useCallback((text: string) => {
    if (!enabledRef.current) return;
    clearWatcher();
    stopListening();
    go("speaking");
    engine.current.speak(forSpeech(text), {
      onEnd: () => {
        if (!enabledRef.current) { go("off"); return; }
        listen();
      },
    });
  }, [listen, stopListening]);

  /** Skip the rest of the question being read, and listen now. */
  const interrupt = useCallback(() => {
    engine.current.stopSpeaking();
    listen();
  }, [listen]);

  /** They started typing mid-sentence: close the mic and let them carry on by
      hand. What was heard is already in the box (it was shown there), so it is
      not handed over a second time. */
  const pause = useCallback(() => {
    clearWatcher();
    stopListening();
    latest.current = "";
    setTranscript("");
    go("review");
  }, [stopListening]);

  /** The answer is on its way: keep the mic shut until the next question. */
  const hold = useCallback(() => {
    clearWatcher();
    stopListening();
    engine.current.stopSpeaking();
    latest.current = "";
    setTranscript("");
    go("waiting");
  }, [stopListening]);

  /** Drop whatever is in flight. The page asks the current question again. */
  const reset = useCallback(() => {
    clearWatcher();
    stopListening();
    engine.current.stopSpeaking();
    latest.current = "";
    setTranscript("");
    go("off");
  }, [stopListening]);

  const startWatchdog = useCallback(() => {
    if (watchdog.current) clearInterval(watchdog.current);
    watchdog.current = setInterval(() => {
      if (!enabledRef.current) return;
      const p = phaseRef.current;
      const held = performance.now() - phaseSince.current;
      // "off" while voice is enabled means the loop dropped a turn — recover.
      // review and waiting are deliberate pauses and are left alone.
      if (p === "off" && held > STALL_MS) { listenRef.current(); return; }
      if (p === "listening" && !micLive.current && held > STALL_MS) listenRef.current();
    }, WATCHDOG_MS);
  }, []);

  const stopAll = useCallback(() => {
    clearWatcher();
    stopListening();
    engine.current.stopSpeaking();
    mic.current?.stop();
    mic.current = null;
    setLevel(0);
  }, [stopListening]);

  /** Voice mode on or off. Off closes the mic and silences the reader at once. */
  const toggle = useCallback(async () => {
    if (enabledRef.current) {
      enabledRef.current = false;
      setEnabled(false);
      if (watchdog.current) { clearInterval(watchdog.current); watchdog.current = null; }
      stopAll();
      latest.current = "";
      setTranscript("");
      go("off");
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

  useEffect(() => { listenRef.current = listen; }, [listen]);
  useEffect(() => {
    return () => {
      if (watchdog.current) clearInterval(watchdog.current);
      stopAll();
    };
  }, [stopAll]);

  return {
    enabled, supported, phase, transcript, level, error,
    toggle, ask, interrupt, listen, finish, pause, hold, reset, stopAll,
  };
}
