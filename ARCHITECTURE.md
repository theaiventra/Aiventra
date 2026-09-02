# Aiventra v0 — Technical Architecture

Plan only. Nothing built. Scope comes from `business/04-mvp-scope.md`.

**What this system is:** a stateless turn-based interview API where a deterministic Python
state machine drives the conversation and the model is used only for judgement and phrasing.

---

## 0. The one principle everything follows

> **The model classifies. Python decides.**

The LLM never decides whether to move on, how many follow-ups to ask, or when the interview
ends. It answers one narrow question — *was this answer good enough?* — and separately writes
the next question in a given voice. All control flow is deterministic Python.

Why this matters: a single big prompt running the whole interview drifts into agreeableness
within a few turns. Agreeableness is the exact failure mode you're trying to beat, and it's
also unobservable — it degrades silently. Splitting judgement from control makes the hard
behaviour structural instead of hoping the model stays in character.

It also makes the interesting logic **pure and unit-testable with no API calls.**

---

## 1. System shape

```
┌──────────────┐        ┌─────────────────────────────┐       ┌──────────────┐
│  Browser     │        │  FastAPI  (Render, Docker)  │       │ Model        │
│  index.html  │───────▶│                             │──────▶│ provider     │
│  vanilla JS  │  JSON  │  api → engine → model client│       │ + fallbacks  │
│              │◀───────│                             │◀──────│              │
│ holds full   │        │  STATELESS — no session     │       └──────────────┘
│ transcript   │        │  storage, no DB             │
└──────────────┘        └─────────────────────────────┘
      Vercel                    Render (Docker)
```

**Three tiers, one process, no database.**

### Why the server is stateless

The client holds the transcript and sends it with every turn. This is a deliberate choice, not
laziness:

- **Engineering rule #1, applied properly.** No per-user state lives on the server, so there
  is no shared surface for one user's data to leak into another's response. The report
  endpoint receives its data in the request body — the same fix as the ResumeForge download bug.
- **Survives a cold start mid-demo.** Render's free tier sleeps. If session state lived in a
  process dict, a restart while you're sitting in front of a founder would destroy the session.
  Stateless means the next request just works.
- **No session-id guessing surface**, because there are no session ids.

Cost: ~20 exchanges ≈ 15–25 KB per request. Irrelevant.

Accepted trade-off: a client could tamper with its own transcript. In v0 there are no accounts,
no payments, and the user is grading themselves — there is nothing to gain. Revisit at v1.

---

## 2. Components

| # | Component | Responsibility | I/O? |
|---|-----------|----------------|------|
| 1 | `index.html` | Intake form, chat UI, report view | — |
| 2 | `api` (FastAPI routes) | Validation, rate limiting, HTTP | yes |
| 3 | **`engine`** | State machine: checklist updates, next-move decision, stop conditions | **no — pure** |
| 4 | `evaluator` | Classify one answer → strict JSON verdict | model |
| 5 | `questioner` | Write the next question in archetype voice | model |
| 6 | `report` | Assemble report + **verbatim verification** | no |
| 7 | `pdf` | HTML → WeasyPrint → bytes | yes |
| 8 | `model_client` | Provider fallback chain, timeouts, guards | yes |

Component 3 is the one to get right. It has no network calls, so every behavioural rule in the
product can be tested in milliseconds with a fake evaluator.

Single `main.py` is fine again, but keep these as separate modules from the start — the engine
needs to be importable by tests without dragging in HTTP or API keys.

---

## 3. Data model

```python
class ProbeArea(str, Enum):
    PROBLEM_EVIDENCE     = "problem_evidence"
    CUSTOMER_SPECIFICITY = "customer_specificity"
    WHY_NOW              = "why_now"
    FREE_SUBSTITUTE      = "free_substitute"
    TRACTION             = "traction"
    BUSINESS_MODEL       = "business_model"
    MOAT                 = "moat"
    FOUNDER_FIT          = "founder_fit"

class Verdict(str, Enum):
    ANSWERED  = "answered"
    VAGUE     = "vague"
    DODGED    = "dodged"
    CONCEDED  = "conceded"     # "I don't know" — valid and useful

class Intake(BaseModel):
    building: str
    who_for: str
    stage: Literal["idea","prototype","users","revenue"]
    grill_hardest_on: str | None
    dreading: str | None        # weight probes toward this

class AreaState(BaseModel):
    area: ProbeArea
    verdict: Verdict | None = None
    probe_count: int = 0
    evidence_quote: str | None = None    # verbatim span from their answer
    missing: str | None = None

class Turn(BaseModel):
    area: ProbeArea
    question: str
    answer: str | None = None
    verdict: Verdict | None = None

class TurnRequest(BaseModel):
    intake: Intake
    archetype: Literal["seed_vc","incubator_panel","angel"]
    checklist: list[AreaState]
    transcript: list[Turn]
    answer: str

class TurnResponse(BaseModel):
    question: str | None          # None when done
    area: ProbeArea | None
    checklist: list[AreaState]
    verdict: Verdict              # for the just-submitted answer
    turn_number: int
    done: bool
```

Archetypes are **config, not code paths**:

```python
ARCHETYPES = {
  "seed_vc": {
      "voice": "blunt, interrupts, wants numbers not adjectives",
      "aggressiveness": 0.9,
      "max_followups": 2,
      "priority": [TRACTION, FREE_SUBSTITUTE, MOAT, PROBLEM_EVIDENCE, ...],
  },
  ...
}
```

---

## 4. The turn pipeline

`POST /api/interview/turn` — the core of the system.

```
1. validate payload                          (Pydantic)
2. guard: turn_number <= MAX_TURNS (20)      (pure)
3. evaluate(answer, question, area)          → MODEL CALL #1
4. verify quote is verbatim in answer        (pure)
5. update checklist                          (pure)
6. decide next move                          (pure)  ← the state machine
7. generate next question                    → MODEL CALL #2
8. return TurnResponse
```

Steps 4, 5, 6 are pure functions. That's where the product's behaviour lives.

### Step 6 — the decision function

```python
def decide_next(checklist, archetype, turn_number) -> Move:
    current = current_area(checklist)

    if current.verdict in (VAGUE, DODGED) and current.probe_count < cfg.max_followups:
        return Move(FOLLOW_UP, current.area)      # stay on it

    if turn_number >= MAX_TURNS:
        return Move(END)

    nxt = next_untouched_area(checklist, cfg.priority, intake.dreading)
    return Move(ASK_NEW, nxt) if nxt else Move(END)
```

Deterministic, no model, fully testable. **`max_followups` is the single most important tuning
knob in the product** — it is literally "how hard do we refuse to let go."

### Latency

Two sequential model calls per turn (call #2 depends on #1's verdict). Budget ~2–4s. Use a
small fast model for the evaluator — it's a classification task, not a writing task. Show a
typing indicator; a mock investor thinking for two seconds reads as realistic, not broken.

Do **not** merge the two calls to save latency. That merge is exactly how you get an agreeable
interviewer, and it's the whole reason this thing might be a product.

---

## 5. The evaluator

Component 4. The single most important prompt in the system.

**Contract — strict JSON, no prose:**

```json
{
  "verdict": "vague",
  "missing": "no number given for how many users",
  "quote": "we have a lot of interest from students",
  "followup": "How many is a lot? Give me the number."
}
```

### Failure handling — fail toward the harder behaviour

```
parse JSON
  ├─ ok                → use it
  ├─ fenced/prose      → strip fences, retry parse
  ├─ still bad         → ONE repair call with the raw output
  └─ still bad         → default Verdict.VAGUE + generic push
```

The default on failure is **VAGUE**, never ANSWERED. If the evaluator breaks, the product
should get tougher, not softer — a soft failure is indistinguishable from ChatGPT and would
silently destroy the only thing being tested.

### Quote verification

The model will occasionally paraphrase and call it a quote. Verify:

```python
def verify_quote(quote, answer) -> str | None:
    norm = lambda s: " ".join(s.lower().split())
    return quote if quote and norm(quote) in norm(answer) else None
```

A failed quote drops the quote, **not** the verdict.

### Calibration set — build this before any UI

20 answers you have pre-judged (10 weak, 10 strong) as a fixture. Run the evaluator; it should
agree with you on at least 17. If it doesn't, no amount of UI work matters. This is a two-hour
job and it de-risks the entire weekend.

---

## 6. Report — anti-fabrication

Port the Career Evidence Vault rule directly. Two server-side gates before a report is returned:

1. **Every cited quote must appear verbatim in the transcript** (normalized). Non-matching
   citations are stripped.
2. **Every number in the report body must appear in the transcript.** Regex the digits out of
   generated text; if a figure isn't in what the founder actually said, strip the sentence.

```python
def strip_unsupported(section, transcript_text) -> ReportSection | None:
    if not verify_quote(section.quote, transcript_text): return None
    for num in re.findall(r"\d[\d,.]*", section.body):
        if num not in transcript_text: return None
    return section
```

A number can only enter the report if the founder said it. This is a real differentiator
against a free chatbot, which will cheerfully invent a flattering summary — and it's the one
piece of ResumeForge worth carrying forward unchanged.

### 6b. Competitor research — the second kind of evidence

The transcript gate has a hole: facts about *other* companies are never in the founder's
transcript, so the gate would strip every one of them. Competitor claims therefore run through a
separate pipeline with a separate rule.

```
founder interview
      ↓
extract search terms                      app/competitors.py::_search_terms
      ↓
search the web, concurrently               app/research.py::search_many
      ↓
identify direct / indirect / substitute    grounded in numbered results only
      ↓
extract what they do, price, audience      each with the result number it came from
      ↓
strengths and weaknesses
      ↓
gap analysis  ‖  differentiation engine    two concurrent calls
```

**The rule:** a competitor fact is only stated as fact if it traces to a page that was actually
fetched. Concretely, in `competitors.py`:

- the model is required to cite the numbered search result behind each competitor
- citations are resolved back to real `SearchResult` URLs; uncited ones resolve to nothing
- `verified = bool(sources)` — and **pricing is dropped entirely when `sources` is empty**,
  because a wrong price quoted at a founder in a meeting is the worst failure this section has
- with no search key at all, `researched = False` and the whole block is labelled in the UI and
  the PDF as coming from the model's general knowledge

`research.py` is provider-agnostic (Tavily → Brave → Serper) and returns `[]` rather than
raising, so a dead search provider costs you the competitor section, never the report.

The same honesty principle as the transcript gate, applied to a different source of truth: the
founder's own words for their business, a fetched page for anyone else's.

---

## 7. API surface

| Method | Path | Notes |
|---|---|---|
| `GET`  | `/health` | Cheap. Used by the warm ping. |
| `POST` | `/api/interview/start` | intake + archetype → first question |
| `POST` | `/api/interview/turn` | the pipeline above |
| `POST` | `/api/report` | full transcript in body → JSON report |
| `POST` | `/api/report/pdf` | **report data in body**, returns PDF bytes |

Five endpoints. `/api/report/pdf` taking its data in the body — not a session id, not a
server-side lookup — is rule #1 made structural.

---

## 8. Model client & the seven rules

```python
MODELS = ["<primary>", "<fallback-1>", "<fallback-2>"]   # rule #5

async def complete(prompt, *, json_mode=False, timeout=20):
    last = None
    for name in MODELS:
        try:
            return await _call(name, prompt, timeout=timeout)   # rule #4: timeout + guard
        except (ModelNotFound, RateLimited, Timeout) as e:
            last = e; continue
    raise AllModelsFailed(last)
```

| Rule | Where it lands here |
|---|---|
| 1 — no per-user state in shared storage | Stateless server; PDF data in request body |
| 2 — never rate-limit CORS preflight | Limiter middleware returns early on `OPTIONS` |
| 3 — check status before parsing JSON | Frontend `fetch` wrapper: `res.ok` → `res.text()` → parse |
| 4 — guard third-party calls | Timeout + try/except on every model call |
| 5 — pin against deprecation | `MODELS` fallback chain above |
| 6 — memory limits aren't catchable | WeasyPrint, never headless Chromium; cap transcript at 20 turns |
| 7 — deploy config matches code | Dockerfile + start command reviewed together at deploy |

Frontend fetch wrapper (rule #3), one place, used by everything:

```js
async function api(path, body) {
  const res = await fetch(BASE + path, {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)});
  const text = await res.text();                 // read text FIRST
  if (!res.ok) throw new ApiError(res.status, text);
  return JSON.parse(text);
}
```

---

## 9. Deployment

- **Backend:** Render, **Docker** — WeasyPrint needs Pango/Cairo, which is why Docker rather
  than a plain Python service. Known from last time.
- **Frontend:** Vercel, static.
- **Cold starts:** `/health` + warm ping on page load + external uptime ping.
  **Before a founder session, hit the site once yourself.** A 40-second cold start in front of
  a user reads as "broken product," and you'll get feedback on your hosting instead of your idea.
- **Secrets:** env vars only, never in code. `.env.example` documents shape.
- **CORS:** explicit allowlist of the Vercel origin. `OPTIONS` exempt from rate limiting.

---

## 10. Testing

| Layer | How |
|---|---|
| `engine` (pure) | pytest with a fake evaluator. Assert: 2 vague answers → 2 follow-ups then advance; conceded advances immediately; hard stop at MAX_TURNS. |
| `evaluator` | The 20-answer calibration fixture. Track agreement rate over time. |
| Report gates | Feed a fabricated quote and a fabricated number; assert both are stripped. |
| End-to-end | 3 golden transcripts (strong founder / vague founder / hostile founder) run against a stubbed model. |

The engine being pure means the behavioural rules are testable without a single API call —
worth the module separation on its own.

---

## 11. Deliberately not abstracted

Naming these so they're a choice rather than an oversight:

- **No database layer.** No repository pattern, no ORM. When v1 needs persistence, the seam is
  `TurnRequest`/`TurnResponse` — swap client-held transcript for a stored one behind the same
  contract.
- **No auth.** Seam: a `user_id` on the request; every query scoped by it from day one when it
  arrives.
- **No provider abstraction beyond `complete()`.** One function is enough; an interface
  hierarchy for two providers is overhead.
- **No streaming.** Adds real complexity to the two-call pipeline for a 2-second gain.
  Revisit only if founders say the wait is annoying.

---

## 12. Risks

| Risk | Severity | Mitigation |
|---|---|---|
| **Evaluator too soft** | **Kills the product** | Calibration set before UI; default-to-VAGUE on failure |
| Interrogation fatigue — user quits | High | `MAX_TURNS=20`, `max_followups=2`, visible progress |
| Cold start during a live demo | High | Warm ping before every session |
| Latency per turn feels sluggish | Medium | Small model for evaluator; typing indicator |
| Cost per session (~40 calls) | Low | Cheap model for evaluator; cap turns |
| Model deprecation | Low | Fallback chain |

The top row is the only one that's actually about whether this is a business. Everything else
is engineering you already know how to do.

---

## Build order

1. `engine` + tests, with a fake evaluator — **no model calls at all**
2. Evaluator + calibration fixture
3. `/api/interview/turn` wiring
4. Minimal chat UI
5. Report + verification gates
6. PDF
7. Deploy, warm ping, then a real run against your own startup

Steps 1 and 2 are the product. Steps 3–7 are plumbing you've done before.
