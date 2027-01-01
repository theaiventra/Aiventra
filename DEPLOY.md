# Deploying Aiventra

GitHub → Render (backend) → Vercel (frontend). About 40 minutes.

**Supabase is not part of this yet.** The backend is stateless — it stores nothing — so there
is no schema to create and no connection string to set. Adding it now would be an empty
database that nothing reads. See §7 for when that changes.

---

## 0. Push to GitHub

Make the repo **private**.

```powershell
cd C:\Users\1234k\dev\pitcher
git init
git branch -M main
```

Stage by name. **Never `git add .`** — that is how business docs reached a public repo for 49
commits last time.

```powershell
git add .gitignore .env.example
git add CLAUDE.md README.md RUN.md DEPLOY.md DESIGN.md ARCHITECTURE.md

git add backend/.gitignore backend/.env.example backend/Dockerfile backend/README.md
git add backend/requirements.txt backend/pytest.ini
git add backend/app backend/tests

git add frontend/.gitignore frontend/.env.example frontend/README.md
git add frontend/package.json frontend/tsconfig.json frontend/next.config.mjs
git add frontend/postcss.config.mjs frontend/tailwind.config.ts
git add frontend/app frontend/components frontend/lib
```

### Check before you commit

```powershell
git status --short
git ls-files | Select-String "business|\.env$|node_modules|\.venv"
```

The second command **must return nothing**. If it lists anything, stop and fix `.gitignore`
before the first push — history is much harder to clean than a staging area.

Then:

```powershell
git commit -m "Aiventra: interview engine, report analyst, voice pitch room"
git remote add origin https://github.com/ojusgcodes/aiventra.git
git push -u origin main
```

> `business/`, `.env`, `node_modules/`, `.venv/` and `.next/` are all gitignored. The
> `Aiventra_Build_Plan.pdf` at the root is deliberately not staged — it is a business
> document.

---

## 1. Get an AI API key

**Gemini, free tier** — `aistudio.google.com/apikey` → Create API key. No billing required.

Copy the **exact model IDs** from AI Studio into `MODEL_CHAIN`. The free tier covers Flash and
Flash-Lite; Pro requires billing.

> **Before you put a founder through this:** on a free tier, providers may use submitted
> content to improve their products, and the browser sends microphone audio to its speech
> service for transcription. Founders will be sharing confidential traction and strategy. Move
> to a paid tier, or say so in one sentence before you start. Do not skip this.

---

## 1b. Get a web search key

Optional, but the competitor section is much weaker without it.

**Tavily** — `tavily.com` → sign up → copy the key. The free tier covers 1,000 searches a
month; a full report uses about five.

With a key, the report searches the web, and every competitor whose facts came from a fetched
page is marked **Checked** and links to that page. Without one, the same section still appears
but is labelled as coming from the model's general knowledge — which is the honest thing to
say, and the thing a founder will test you on.

Set `TAVILY_API_KEY` on Render in §2. `BRAVE_API_KEY` and `SERPER_API_KEY` are fallbacks; one
key is enough.

> Prices go stale. The report only prints a competitor's price when a fetched page backs it,
> and the code drops it otherwise — quoting a wrong price at a founder is worse than saying
> nothing. Spot-check before you cite one in a meeting anyway.

---

## 2. Backend on Render

**New** → **Web Service** → connect the repo.

| Field | Value |
|---|---|
| Root Directory | `backend` |
| Runtime | **Docker** |
| Dockerfile Path | `./Dockerfile` |
| Instance Type | Free |
| Health Check Path | `/health` |

The Dockerfile installs Pango and Cairo for WeasyPrint, which is why this is a Docker service.

**Environment:**

```
GEMINI_API_KEY   = <your key>
MODEL_CHAIN      = gemini:gemini-flash-latest
EVALUATOR_CHAIN  = gemini:gemini-flash-lite-latest
TAVILY_API_KEY   = <your search key, optional>
SUPABASE_URL     = https://<project>.supabase.co
SUPABASE_ANON_KEY = <anon key>
SUPABASE_JWT_SECRET = <Project Settings -> API -> JWT Secret>
REPORT_SIGNING_SECRET = <stable random server-only secret, at least 32 random bytes>
ALLOWED_ORIGINS  = http://localhost:3000
ENV              = production
```

`EVALUATOR_CHAIN` should stay on a fast model — it runs once per answer during interviews and
once per turn during a live pitch, where latency is felt directly.

Leave `ALLOWED_ORIGINS` for now; you come back for it in §4.

First build takes 5–10 minutes. Verify at `https://<service>.onrender.com/health`:

```json
{"status":"ok","keys":{"anthropic":false,"gemini":true}}
```

**Copy the Render URL.**

---

## 3. Frontend on Vercel

**Add New** → **Project** → same repo.

| Field | Value |
|---|---|
| Framework Preset | Next.js |
| Root Directory | `frontend` |

**Environment Variables:**

```
NEXT_PUBLIC_API_URL = https://<service>.onrender.com
NEXT_PUBLIC_SUPABASE_URL = https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY = <anon key>
```

No trailing slash.

> **`NEXT_PUBLIC_` variables are compiled in at build time, not read at runtime.** Change this
> later and you must redeploy, or the old URL stays baked into the JavaScript. This catches
> almost everyone once.

Deploy.

---

## 4. Point the backend back at the frontend

Render → **Environment** → edit:

```
ALLOWED_ORIGINS = https://aiventra-peach.vercel.app,http://localhost:3000
```

Use your real Vercel domain. Keep localhost so you can still develop against production. Save;
Render redeploys automatically.

> **Vercel preview deployments get unique URLs** (`aiventra-git-branch-you.vercel.app`) which
> are not in the allowlist, so CORS blocks them. Demo on the production domain.

---

## 5. Verify, one layer at a time

1. `https://<render>.onrender.com/health` → `"gemini": true`
2. Vercel URL → `/onboarding` → **Fill with demo data** → **Start interview**
3. Answer badly on purpose — *"there's a lot of interest"* — expect **Too vague** and a
   **Following up** question
4. Finish, generate the report
5. `/report/<id>` → **Take the AI mock pitch** → allow the microphone → speak

| Symptom | Cause |
|---|---|
| "Cannot reach the API" | `ALLOWED_ORIGINS` wrong, or Vercel not redeployed |
| Requests going to `localhost:8000` | `NEXT_PUBLIC_API_URL` set after the build. Redeploy |
| 503 | No key found by the backend |
| 502 | Every model in the chain failed. Check the model ID |
| 50s wait, then works | Cold start. See §6 |
| Mic prompt never appears | Voice needs HTTPS. Vercel provides it; check you are not on a plain-HTTP preview |

---

## 6. Two things that will bite during a demo

### Cold starts

Render's free tier **sleeps after 15 minutes idle**; the next request takes 30–60 seconds. You
get 750 instance hours per month, enough for one always-on service.

A founder staring at a blank screen for 50 seconds concludes your product is broken, and you
get feedback on your hosting instead of your idea.

- **Open the site yourself five minutes before any session.** Free, and it works.
- An external uptime pinger on `/health` every 10 minutes.
- Render Starter is $7/month and removes sleep entirely. Worth it for the week you are running
  founder sessions.

Vercel does not sleep. Only the backend does.

### Free-tier rate limits

Gemini's free tier runs around 10 requests per minute. Watch two things:

- **A full report is now ~9 model calls**, 5 of them concurrent, plus up to 5 web searches.
  That is close enough to the free tier's ~10 per minute that **two founders generating a full
  report in the same minute will trip it.** Stagger them, or move to a paid tier for the week
  you are running sessions.
- **A full mock pitch is ~9 calls** spread over ten minutes. Fine.
- The quick overview is 1 call and does no research. Use it when you are demoing to a group.

If you are demoing to more than one person at once, either stagger them or move to a paid
tier. A 429 mid-pitch surfaces as a 502 and ends the meeting.

---

## 7. Supabase — accounts and memory

1. Create a project at `supabase.com`. Free tier is ample; your data is plain text.
2. **SQL Editor → paste `backend/migrations/001_memory.sql` → Run.** Creates all eleven
   tables, the enums, the indexes, Row Level Security policies and the signup trigger. Safe
   to re-run.
3. **Authentication → Providers:** enable Google and GitHub, and turn on email. Set the
   redirect URL to `https://<your-domain>/auth/callback`. Skip Apple — it needs the $99/year
   Apple Developer Program.
4. **Project Settings → API:** copy the URL and the **anon** key into both Render and Vercel,
   and the **JWT Secret** into Render only.

> **The `service_role` key must never leave the Supabase dashboard.** It bypasses Row Level
> Security completely. A `NEXT_PUBLIC_` prefix on it would ship full database access to every
> visitor's browser.

Without these variables the product still works — it simply cannot save, and the dashboard
falls back to this browser's local storage.

Until then the frontend keeps transcripts and reports in the browser's `localStorage`, which is
enough for five founders and costs nothing.

---

## Cost

| Service | Now | If you need always-on |
|---|---|---|
| Vercel | Free | Free |
| Render | Free (sleeps) | $7/month |
| Gemini | Free tier | Pay per token |
| Supabase | Not used | Free tier when added |

You can run all five founder sessions for nothing. The only thing worth paying for is Render's
$7 during the week you are actually demoing.

---

## Before you push

```powershell
cd C:\Users\1234k\dev\pitcher\backend  ; python -m pytest tests/ -q
cd C:\Users\1234k\dev\pitcher\frontend ; npm run build
```

95 backend tests should pass in about 3 seconds. The frontend build is the check I cannot run
for you — do it before the first deploy, not after.
