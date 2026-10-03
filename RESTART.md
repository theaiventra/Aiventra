# Picking Aiventra back up

Last worked on 5 September 2026. Written 1 October 2026 after a month away.

---

## 0. The first thing to check — is the repo even current?

**This is the thing that bit you repeatedly.** There are two folders:

| Folder | What it is |
|---|---|
| `C:\Users\1234k\OneDrive\Desktop\Pitcher` | the working folder — where code gets written |
| `C:\Users\1234k\dev\pitcher` | the **git repo** — the only thing Render and Vercel ever see |

Code written in the first does nothing until it is copied to the second and pushed. Twice,
finished features sat uncopied for whole sessions while the live site stayed old and looked
broken.

Check before anything else:

```powershell
cd C:\Users\1234k\dev\pitcher
git log --oneline -3
git status --short
```

If the last commit is older than 5 September, or `git status` shows modified files, the repo
is behind. Fix it in one command (see §4) before writing any new code.

---

## 1. Where things stand

**Built and working.** Adaptive interview across nine areas; five-label evaluator; deterministic
follow-ups; quick (5 min) and full (15 min) modes; scored report with reasoning; competitor
research with enforced sourcing; a spoken mock investor pitch with scored debrief; voice mode
with real speech detection; a plain-English glossary with per-question hints and tappable answer
options.

**The architecture in one line.** *The model classifies; Python decides.* A separate model call
labels each answer; deterministic code decides whether to follow up. That is what stops the
interviewer drifting into agreeableness, and it is the whole product.

**Two guarantees enforced in code, not asked of the model:**

- no figure enters a report unless the founder said it in their own words
- no competitor fact is stated unless it traces to a page that was actually fetched

**Last session added:** the interview now remembers what you already told it and never re-asks;
it answers you if you ask *"what do you mean?"*; and every question offers tappable answers so
nobody has to type a paragraph.

**The number that matters:** 8 founder sessions run, **zero repeat users**, zero paying users.

---

## 2. How to run it locally

Two terminals. Backend first — the frontend is useless without it.

### Terminal 1 — backend (FastAPI, port 8000)

```powershell
cd C:\Users\1234k\dev\pitcher\backend
.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000
```

First time on a new machine, before that:

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```

Then edit `.env` and add at least one key. Gemini's free tier is enough:

```
GEMINI_API_KEY=AIza...
```

Check it came up: open <http://localhost:8000/health>. It returns which keys it found. If
`gemini` is `false`, the `.env` is wrong and nothing downstream will work.

### Terminal 2 — frontend (Next.js, port 3000)

```powershell
cd C:\Users\1234k\dev\pitcher\frontend
npm install
npm run dev
```

Open <http://localhost:3000>.

---

## 3. How to check the output is actually right

Four checks, cheapest first. Run all four before pushing.

### 3a. Backend tests — 2 seconds

```powershell
cd C:\Users\1234k\dev\pitcher\backend
python -m pytest tests/ -q
```

**Expect `166 passed, 2 skipped`.** The 2 skips are the PDF tests — WeasyPrint needs the GTK
runtime, which is not installed on Windows. That is fine; it works in Docker on Render.

If the number is lower than 166, the repo is behind the working folder.

### 3b. Frontend build — the check that catches type errors

```powershell
cd C:\Users\1234k\dev\pitcher\frontend
npm run build
```

`npm run dev` will happily run code that fails to build. A TypeScript error has shipped to
Vercel before precisely because only `dev` was run. **Never push without this.**

### 3c. Use it yourself — the check that catches everything else

Go to <http://localhost:3000> → **Start analysis** → **Fill with demo data** → **Start interview**.

Then answer the first question badly on purpose:

> *"founders really struggle with this, there's a lot of interest"*

You should see a **"A bit more detail would help"** chip, a short note on what was missing, and a
**Following up** question that re-asks the same point instead of moving on.

Then answer the next one properly, with a real number, and watch it advance.

**That contrast is the entire product thesis.** If it does not feel different from ChatGPT when
you use it yourself, that is your answer and it cost you an afternoon.

Also worth clicking through each time:

- a **term chip** under a question — tap it, a plain-English definition should open
- a **tappable answer option** — tapping one should send it as your answer
- type *"what do you mean by this question?"* — it should explain, then re-ask, and the question
  should still be standing
- finish the interview, generate the report, check section 05 **Competition** and 06 **Where you
  can win** both have content
- the **logo** on every page should go to the landing page

### 3d. Check the PDF renders

From the report page, click download. If WeasyPrint is missing locally it falls back to the
browser print dialog, which is expected on Windows.

---

## 4. How to push to GitHub

One command. It copies, tests, builds, stages by name, checks nothing sensitive is tracked,
shows you the diff, and asks before pushing.

```powershell
cd C:\Users\1234k\dev\pitcher
.\sync.ps1 -Message "what changed"
```

If PowerShell blocks the script:

```powershell
Set-ExecutionPolicy -Scope Process -Bypass
```

It **refuses to stage anything** if the tests fail or the build breaks, and **refuses to push**
if `business/` or a `.env` has reached the index. There is no `git add .` anywhere in it — that
is how business documents reached a public repo for 49 commits on the last project.

Add `-SkipBuild` only when you are not deploying.

### What happens after a push

Render rebuilds the backend (5&ndash;10 minutes), Vercel rebuilds the frontend (1&ndash;2 minutes).
Both are automatic. Confirm the right commit actually deployed:

```powershell
git rev-parse --short HEAD
```

Compare that against the commit shown in the Render dashboard. **Then open the live site and
click through §3c again.** Features have been built correctly and never reached production more
than once; ten minutes on the live URL catches it.

---

## 5. Two things that will bite

**Render's free tier sleeps after 15 minutes.** The next request takes 30&ndash;60 seconds. A
founder staring at a blank screen concludes your product is broken. Open the site five minutes
before any session, or pay the $7/month during a testing week.

**Rate limits.** A full report is about 9 model calls plus up to 5 web searches. Gemini's free
tier is roughly 10 per minute, so two people generating a full report in the same minute will
trip it. The quick overview is 1 call and does no research — use that for group demos.

---

## 6. What to pick up

**The honest answer is not a feature.** You have 8 sessions and nobody has used it twice. The
cheapest test of everything below is going back to those 8 founders and asking them to run it
again on the same startup. That is eight messages and it is still undone.

If you are building, the order from the gap analysis
(`business/08-vision-gap-analysis.md`):

1. **Failure-mode and pre-mortem analysis** &mdash; *"where can this fail, and in which
   situation"* is in your own vision, it is the least substitutable thing on the list, and it
   extends the existing report with no new architecture.
2. **Accounts and persistence** &mdash; unglamorous, but it unlocks re-analysis over time
   (*"your readiness went 4.2 &rarr; 6.8"*), which is the direct answer to the objection that
   this is an episodic need. Everything above layer 2 depends on it.
3. **Institutional matching** &mdash; incubators and IICs, published criteria, real budgets.

**Not next:** investor intelligence, founder network, mentorship, investment platform. Each is a
different company, and the first fails question 5 of your own scorecard.

Still undecided from before the break: you never picked a UI direction from the seven mockups.

---

## Where everything lives

| What | Where |
|---|---|
| How to run locally | `RUN.md` |
| How to deploy from scratch | `DEPLOY.md` |
| System design and the two guarantees | `ARCHITECTURE.md` |
| Design system and UX strategy | `DESIGN.md` |
| Standing context for any AI session | `CLAUDE.md` |
| Business docs (gitignored, never pushed) | `business/` |
| Honest state vs the long-term vision | `business/08-vision-gap-analysis.md` |
