# Aiventra — backend

FastAPI. **Stateless**: the client holds the transcript and sends it with each turn, so
there is no per-user state on the server and a cold restart mid-demo cannot destroy a session.

## Run it

```powershell
cd C:\Users\1234k\dev\pitcher\backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```

Open `.env` and add **at least one** key. Gemini has a free tier that will cover your five
founder sessions:

```
ANTHROPIC_API_KEY=sk-ant-...
GEMINI_API_KEY=AIza...
```

Then:

```powershell
uvicorn app.main:app --reload --port 8000
```

Check it: http://localhost:8000/health — it reports which keys it found.
Interactive docs: http://localhost:8000/docs

Run the frontend in a **second terminal** (`npm run dev` in `frontend/`). It defaults to
`http://localhost:8000`.

> Note: WeasyPrint on Windows needs the GTK runtime for PDF export. Everything else works
> without it; only `/api/report/pdf` will fail. The Docker image installs the Linux
> equivalents, so deployment is unaffected.

## Tests

```powershell
python -m pytest tests/ -q
```

36 tests, about 3 seconds, **no API keys and no network required**. That is deliberate —
the model layer is stubbed, so the engine, routing, validation and verification gates are all
testable offline.

- `test_engine.py` — the behavioural rules. Two vague answers produce two follow-ups then it
  moves on; a conceded answer advances immediately; probe counts never exceed the cap.
- `test_verify.py` — the anti-fabrication gates.
- `test_api.py` — the endpoints end to end, including that a fabricated number in a generated
  summary is stripped before it can reach the founder.

## Architecture

| Module | Job | Network? |
|---|---|---|
| `engine.py` | State machine: follow up, advance, or end | **no — pure** |
| `verify.py` | Anti-fabrication gates | **no — pure** |
| `evaluator.py` | Classify one answer, strict JSON | yes |
| `questioner.py` | Write the next question in the archetype's voice | yes |
| `analyst.py` | Build the report, three calls fanned out concurrently | yes |
| `investor.py` | Mock investor, seeded from the weakest scores | yes |
| `model_client.py` | Provider fallback chain, timeouts, JSON repair | yes |
| `pdf.py` | WeasyPrint rendering | no |

**The model classifies; Python decides.** The LLM never chooses whether to move on, how many
follow-ups to ask, or when to stop. It answers one narrow question — *was that answer good
enough?* — and separately writes prose. That split is why the interviewer does not drift into
being agreeable, and why the interesting logic is testable without a single API call.

## Endpoints

| Method | Path | Notes |
|---|---|---|
| `GET` | `/health` | Reports which keys are configured |
| `POST` | `/api/interview/start` | profile → first question + empty checklist |
| `POST` | `/api/interview/turn` | evaluate, update checklist, decide, ask |
| `POST` | `/api/report` | transcript → full report |
| `POST` | `/api/investor` | report + history → next challenge |
| `POST` | `/api/report/pdf` | **report in the body** → PDF bytes |

## The seven rules, and where each one lives

1. **No per-user state in shared storage** — stateless server; `/api/report/pdf` renders from the request body.
2. **Never rate-limit CORS preflight** — the middleware returns early on `OPTIONS`. There is a test that fires 80 preflights and asserts none get a 429.
3. **Check status before parsing JSON** — `request()` in the frontend reads `text()` first.
4. **Guard third-party calls** — 60s timeout on every provider call, all wrapped.
5. **Pin against deprecation** — `MODEL_CHAIN` falls through on 404, 429 or 5xx.
6. **Memory limits are not catchable** — WeasyPrint, never headless Chromium.
7. **Deploy config matches the code** — the Dockerfile installs Pango/Cairo *because* `pdf.py` needs them.

## Configuration

`MODEL_CHAIN` is tried in order, `provider:model`, comma-separated. `EVALUATOR_CHAIN` is
separate and should point at a cheap fast model — classification, not writing.

If a model name is retired, the chain moves to the next entry rather than 500-ing. If every
entry fails you get a 502 with a clear message. If no key is set at all you get a 503 that
tells you so — it does **not** quietly serve canned questions and pretend the AI is working.

## Deploy

Render, Docker (the `Dockerfile` is ready). Set the env vars in the dashboard, add your Vercel
URL to `ALLOWED_ORIGINS`. Add an external uptime ping to `/health` to blunt cold starts, and
warm the site yourself before a founder session.
