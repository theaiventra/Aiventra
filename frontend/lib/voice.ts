"use client";

/**
 * Speech engine. THE SWAP POINT for audio.
 *
 * Web Speech today. To move to Whisper + ElevenLabs, write another object with
 * the same VoiceEngine shape and change getEngine(). No component knows which
 * engine is running.
 *
 * Chrome's Web Speech API has several documented misbehaviours that this file
 * exists to absorb:
 *   - recognition stops on its own after a few seconds of quiet, ignoring
 *     `continuous`, so it must be restarted
 *   - getVoices() is empty until `voiceschanged` fires
 *   - synthesis silently stops after ~15s unless pause/resume is pumped
 *   - cancel() immediately followed by speak() can drop the utterance
 */

export interface ListenHandle {
  stop: () => void;
  abort: () => void;
}

export interface ListenCallbacks {
  onPartial: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (err: string) => void;
  onEnd: () => void;
  /** Fires when the browser confirms the mic is live. Used by the watchdog. */
  onStart?: () => void;
}

export interface VoiceEngine {
  readonly name: string;
  isSupported(): boolean;
  primeVoices(): void;
  speak(text: string, opts?: { onEnd?: () => void; onStart?: () => void }): void;
  stopSpeaking(): void;
  isSpeaking(): boolean;
  listen(cb: ListenCallbacks): ListenHandle;
}

/* ---------------- Web Speech typings ---------------- */

interface SRAlt { transcript: string }
interface SRResult { readonly isFinal: boolean; readonly length: number; [i: number]: SRAlt }
interface SREvent extends Event { readonly resultIndex: number; readonly results: { readonly length: number; [i: number]: SRResult } }
interface SRErrorEvent extends Event { readonly error: string }
interface SRLike extends EventTarget {
  continuous: boolean; interimResults: boolean; lang: string; maxAlternatives: number;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: SRErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}
type SRCtor = new () => SRLike;

function getSRCtor(): SRCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/* ---------------- voice selection ---------------- */

let cachedVoice: SpeechSynthesisVoice | null = null;

const PREFERRED = [
  "Microsoft Aria", "Microsoft Ryan", "Microsoft Guy", "Microsoft Sonia",
  "Google UK English Male", "Google UK English Female", "Google US English",
  "Samantha", "Daniel", "Karen",
];

function pickVoice(): SpeechSynthesisVoice | null {
  if (cachedVoice) return cachedVoice;
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  for (const name of PREFERRED) {
    const v = voices.find((x) => x.name.includes(name));
    if (v) { cachedVoice = v; return v; }
  }
  // avoid the low-quality "compact"/"eSpeak" fallbacks where possible
  const en = voices.filter((v) => v.lang.startsWith("en") && !/compact|espeak/i.test(v.name));
  cachedVoice = en[0] ?? voices[0];
  return cachedVoice;
}

/* ---------------- engine ---------------- */

let pump: ReturnType<typeof setInterval> | null = null;
/** Incremented on every speak/stop so stale callbacks can be ignored. */
let speakToken = 0;

const webSpeech: VoiceEngine = {
  name: "web-speech",

  isSupported() {
    return typeof window !== "undefined" && getSRCtor() !== null && "speechSynthesis" in window;
  },

  /** Call once early: getVoices() is async and empty on first paint. */
  primeVoices() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    pickVoice();
    window.speechSynthesis.onvoiceschanged = () => { cachedVoice = null; pickVoice(); };
  },

  isSpeaking() {
    return typeof window !== "undefined" && "speechSynthesis" in window && window.speechSynthesis.speaking;
  },

  speak(text, opts) {
    if (typeof window === "undefined") return;
    const synth = window.speechSynthesis;
    synth.cancel();
    speakToken += 1;
    const myToken = speakToken;

    // cancel() is async in Chrome; a beat here stops the next utterance vanishing
    window.setTimeout(() => {
      // a stopSpeaking() during the delay must cancel this queued utterance
      if (myToken !== speakToken) return;
      const u = new SpeechSynthesisUtterance(text);
      const v = pickVoice();
      if (v) { u.voice = v; u.lang = v.lang; }
      u.rate = 1.04;
      u.pitch = 1.0;
      u.volume = 1.0;

      let ended = false;
      const finish = () => {
        if (ended) return;
        ended = true;
        if (pump) { clearInterval(pump); pump = null; }
        if (guard) { clearTimeout(guard); guard = null; }
        if (myToken === speakToken) opts?.onEnd?.();
      };

      // Chrome sometimes never fires onend at all. Without this the whole loop
      // stalls with the mic shut — the "zoning out" failure. Estimate how long
      // the speech should take and force the callback if it overruns.
      const words = text.trim().split(/\s+/).length;
      const estimatedMs = (words / 165) * 60000 + 1200;   // ~165 wpm at rate 1.04
      let guard: ReturnType<typeof setTimeout> | null = setTimeout(finish, estimatedMs + 4000);

      u.onstart = () => {
        opts?.onStart?.();
        // Chrome halts synthesis after ~15s. Only pump for utterances long
        // enough to need it — pumping short ones can itself suppress onend.
        if (estimatedMs > 12000) {
          if (pump) clearInterval(pump);
          pump = setInterval(() => {
            if (!synth.speaking) { if (pump) { clearInterval(pump); pump = null; } return; }
            synth.pause(); synth.resume();
          }, 9000);
        }
      };
      u.onend = finish;
      u.onerror = finish;   // cancelled utterances fire error, not end

      synth.speak(u);
    }, 60);
  },

  stopSpeaking() {
    if (typeof window === "undefined") return;
    speakToken += 1;               // invalidates any queued or in-flight utterance
    if (pump) { clearInterval(pump); pump = null; }
    window.speechSynthesis.cancel();
  },

  listen({ onPartial, onFinal, onError, onEnd, onStart }) {
    const Ctor = getSRCtor();
    if (!Ctor) {
      onError("Speech recognition is not available in this browser.");
      return { stop: () => {}, abort: () => {} };
    }

    let rec: SRLike | null = null;
    let finalText = "";
    let closed = false;
    let restartAttempts = 0;
    let restartTimer: ReturnType<typeof setTimeout> | null = null;

    const build = () => {
      const r = new Ctor();
      r.continuous = true;
      r.interimResults = true;
      r.lang = "en-IN";
      r.maxAlternatives = 1;

      r.onstart = () => { onStart?.(); };

      r.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i];
          const chunk = res[0]?.transcript ?? "";
          if (res.isFinal) finalText += chunk + " ";
          else interim += chunk;
        }
        onPartial((finalText + interim).trim());
      };

      r.onerror = (e) => {
        // no-speech and aborted are normal in a long session — never surface them
        if (e.error === "no-speech" || e.error === "aborted") return;
        onError(
          e.error === "not-allowed"
            ? "Microphone blocked. Allow it from the icon in the address bar, then reload."
            : e.error === "audio-capture"
            ? "No microphone found."
            : e.error === "network"
            ? "Speech recognition needs an internet connection."
            : `Speech recognition error: ${e.error}`
        );
      };

      // Chrome ends recognition on its own. If we are still listening, restart.
      // A failed restart used to be swallowed here, which killed the mic with no
      // way back. Now it retries with backoff and reports if it truly cannot.
      r.onend = () => {
        if (closed) { onEnd(); return; }
        restartTimer = setTimeout(() => {
          if (closed) return;
          try {
            rec = build();
            rec.start();
            restartAttempts = 0;
          } catch {
            restartAttempts += 1;
            if (restartAttempts > 5) {
              onError("Microphone stopped responding. Reload the page.");
              return;
            }
            r.onend?.();   // try again with a longer delay
          }
        }, 180 * Math.max(1, restartAttempts));
      };

      return r;
    };

    try {
      rec = build();
      rec.start();
    } catch {
      onError("Could not start the microphone.");
    }

    const shutdown = (emitFinal: boolean) => {
      closed = true;
      if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
      try { rec?.abort(); } catch { /* already stopped */ }
      rec = null;
      const t = finalText.trim();
      if (emitFinal && t) onFinal(t);
      onEnd();
    };

    return {
      stop: () => shutdown(true),
      abort: () => shutdown(false),
    };
  },
};

export function getEngine(): VoiceEngine {
  return webSpeech;
}

/** Strip markdown so the synthesiser does not read punctuation aloud. */
export function forSpeech(text: string): string {
  return text.replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();
}
