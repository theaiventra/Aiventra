"use client";

/**
 * Microphone analysis and voice-activity detection.
 *
 * Transcript timers are not a reliable way to know when someone stopped
 * talking: Chrome's interim results arrive in bursts and go quiet mid-sentence.
 * Real voice modes watch the audio signal itself, which is what this does.
 *
 * Also the reason the AI no longer transcribes its own voice: the stream is
 * opened with echo cancellation, and recognition is suspended while it speaks.
 */

export interface MicLevels {
  /** 0–1, smoothed. Drives the orb. */
  level: number;
  /** True while speech energy is above the adaptive noise floor. */
  speaking: boolean;
}

export interface MicOptions {
  /** How far above the measured noise floor counts as speech. */
  margin?: number;
  /** Keep "speaking" true this long after energy drops, so pauses mid-sentence do not end the turn. */
  hangoverMs?: number;
}

export class MicAnalyser {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private raf = 0;
  // No type annotation on purpose: TypeScript infers Float32Array<ArrayBuffer>.
  // Annotating it as Float32Array widens the buffer to ArrayBufferLike, which
  // getFloatTimeDomainData will not accept.
  private buf = new Float32Array(0);

  private noiseFloor = 0.006;
  private calibrating = true;
  private calibrationSamples: number[] = [];
  private lastVoice = 0;
  private smoothed = 0;

  private readonly margin: number;
  private readonly hangoverMs: number;

  onLevels: ((l: MicLevels) => void) | null = null;

  constructor(opts: MicOptions = {}) {
    this.margin = opts.margin ?? 0.012;
    this.hangoverMs = opts.hangoverMs ?? 700;
  }

  get active() { return this.ctx !== null; }

  /** Must be called from a user gesture — browsers block AudioContext otherwise. */
  async start(): Promise<void> {
    if (this.ctx) return;
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,   // stops the AI's own voice being heard
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctor();
    if (this.ctx.state === "suspended") await this.ctx.resume();

    const source = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.6;
    source.connect(this.analyser);
    this.buf = new Float32Array(this.analyser.fftSize);

    this.calibrating = true;
    this.calibrationSamples = [];
    window.setTimeout(() => { this.finishCalibration(); }, 600);

    this.loop();
  }

  private finishCalibration() {
    if (this.calibrationSamples.length) {
      const sorted = [...this.calibrationSamples].sort((a, b) => a - b);
      // median is robust against a cough or a door during calibration
      this.noiseFloor = sorted[Math.floor(sorted.length / 2)];
    }
    this.calibrating = false;
  }

  private rms(): number {
    if (!this.analyser) return 0;
    this.analyser.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
    return Math.sqrt(sum / this.buf.length);
  }

  private loop = () => {
    if (!this.ctx) return;
    const raw = this.rms();

    if (this.calibrating) {
      this.calibrationSamples.push(raw);
    }

    const threshold = this.noiseFloor + this.margin;
    const now = performance.now();
    if (!this.calibrating && raw > threshold) this.lastVoice = now;
    const speaking = !this.calibrating && now - this.lastVoice < this.hangoverMs;

    // normalise against the threshold so the orb reacts visibly at speech volume
    const target = Math.min(1, Math.max(0, (raw - this.noiseFloor) / (threshold * 6)));
    // asymmetric smoothing: rises fast, falls gently — reads as natural
    this.smoothed += (target - this.smoothed) * (target > this.smoothed ? 0.45 : 0.12);

    this.onLevels?.({ level: this.smoothed, speaking });
    this.raf = requestAnimationFrame(this.loop);
  };

  /** Milliseconds since speech was last detected. */
  silenceFor(): number {
    return this.lastVoice ? performance.now() - this.lastVoice : Infinity;
  }

  markVoiceNow() { this.lastVoice = performance.now(); }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.analyser = null;
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.smoothed = 0;
    this.lastVoice = 0;
  }
}

/** Permission check that does not leave a stream open. */
export async function canUseMic(): Promise<boolean> {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
    return true;
  } catch {
    return false;
  }
}
