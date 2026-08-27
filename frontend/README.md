# Aiventra — frontend

Next.js 14 (App Router) + TypeScript + Tailwind. **Frontend only.** Every screen runs on
mock data, so the whole flow is clickable with no backend running.

## Move it out of OneDrive first

`npm install` writes tens of thousands of files into `node_modules/`. Inside a synced
OneDrive folder that causes lock files, truncation and a very unhappy sync client.

```powershell
robocopy "C:\Users\1234k\OneDrive\Desktop\Pitcher\frontend" "C:\Users\1234k\dev\pitcher\frontend" /E
cd C:\Users\1234k\dev\pitcher\frontend
npm install
npm run dev
```

Then open http://localhost:3000

## The flow

| Route | Screen |
|---|---|
| `/` | Landing |
| `/dashboard` | Previous analyses, readiness trend |
| `/profile` | Startup profile form (has a "Fill with demo data" button) |
| `/interview` | Discovery interview — the important one |
| `/analyzing` | Staged generation |
| `/report/aiventra` | Full report |
| `/investor/aiventra` | Mock investor |

Fastest way to see it: `/profile` → **Fill with demo data** → **Start interview** → type
anything as your answers (the mock follows a fixed script regardless) → **Generate report**.

## The interview screen is the product

Three things there are deliberate, and they are what a general chatbot does not do:

- **Follow-ups are visibly marked.** When your answer was thin, the next question carries a
  "Following up" label and an amber left border, plus a chip saying *why* it wasn't enough.
- **Verdicts are shown, not hidden.** Answered / Too vague / Dodged / Conceded. Conceding is
  a legitimate outcome — "I don't know" is recorded and the interview moves on.
- **The coverage rail** shows which of the eight probe areas are done, and a `2×` counter
  where you were pushed twice.

## It is wired to the real backend

`lib/api.ts` now calls the FastAPI service. **Start the backend first** (see `../backend/README.md`),
then run this. It defaults to `http://localhost:8000`; override with `NEXT_PUBLIC_API_URL` in
`.env.local`.

Without the backend running you will see *"Cannot reach the API at http://localhost:8000"* on
the interview screen. That is the error handling working, not a bug.

Between screens, the profile, transcript and finished report are held in `localStorage` —
the server stores nothing. Reports are keyed by id, so `/report/<id>` works for anything this
browser has generated. Accounts and a database arrive in Stage 1.

## Deliberate choices

- **No chart library.** The radar, bars, dial and sparkline are hand-rolled SVG. Nothing to
  load, nothing to break on bad wifi.
- **No `next/font/google`.** It fetches from Google Fonts *at build time* — the build hangs if
  that request is blocked. System font stack instead, so the build is hermetic.
- **No component library.** `components/ui.tsx` is about 100 lines and has no dependencies.
- **No state library.** Each screen owns its own state; nothing needs to be shared yet.

Runtime dependencies: `next`, `react`, `react-dom`. That is the entire list.

## Voice

Two surfaces: the interview (`Voice` in the header) and the mock pitch room (`/pitch/[id]`),
which is voice-first.

### How turn-taking works

End of speech is decided by the **microphone signal**, not by transcript timing. `lib/audio.ts`
opens the stream through an `AnalyserNode`, measures RMS energy each frame, calibrates a noise
floor over the first 600ms, and applies a hangover window so a pause mid-sentence does not end
your turn. Transcript timers were the original approach and they were unreliable — Chrome's
interim results arrive in bursts and go quiet mid-answer.

- **Interview:** silence → short cancellable countdown → send. The countdown exists because a
  misheard answer would otherwise be judged as vague.
- **Pitch room:** silence → send. No countdown, no send button; a real meeting has neither.
  Speaking over the investor cuts them off automatically.

### The bugs this layer absorbs

Chrome's Web Speech API misbehaves in several documented ways. `lib/voice.ts` handles them:

| Problem | Fix |
|---|---|
| Mic transcribes the AI's own voice | `echoCancellation` on the stream, plus recognition suspended while speaking |
| Recognition stops after a few seconds despite `continuous` | Auto-restart on unexpected `onend` |
| `getVoices()` empty on first load → robotic default | Wait for `voiceschanged`, then pick a good voice |
| Synthesis silently halts after ~15s | Pump `pause()`/`resume()` every 9s while speaking |
| `cancel()` then `speak()` drops the utterance | Brief delay between them |
| Cancelled utterances fire `error`, not `end` | Both routed to the same handler so callers never hang |
| `no-speech` / `aborted` shown as errors | Both treated as normal in a long session |

### Notes

- **Chrome or Edge only.** Elsewhere the control is disabled and the text path is unaffected.
- **Mic permission is requested on click** — `AudioContext` requires a user gesture.
- **No backend changes, no extra keys.** Speech becomes text, the existing endpoints run
  unchanged, the reply is spoken back.
- **Deliberately not a speech-to-speech model.** Those replace the evaluator and the phase
  machine with a black box that just chats, removing the only thing separating this from a
  general chatbot. Latency is 2–4s per turn as a result; a fast model is used for pitch turns.
- **Privacy:** the browser sends audio to its speech service for transcription. Say so before
  putting a founder through it.
- **Accuracy:** expect errors on startup jargon (TAM, CAC, pre-seed, ARR). The live transcript
  is always visible for this reason.

Swapping to Whisper + ElevenLabs means writing one more object with the `VoiceEngine` shape in
`lib/voice.ts` and changing `getEngine()`. Nothing else changes. No component knows which engine is running.

## Not built (frontend stubs only)

Sign-in goes straight through. Pitch-deck generation is not present. These are Stage 1+ per
`../Aiventra_Build_Plan.pdf`.

## Verification status

Import/export consistency, probe-area integrity and every type-literal union were checked
programmatically and pass. The backend has 36 passing tests covering the same contract.

A full `next build` could not be completed in my sandbox — it was blocked on network, not on
your code — so **run `npm run build` once locally** before you demo. If anything fails, paste
the error and I'll fix it.
