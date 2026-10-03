# Shipping the memory release — ordered runbook

Follow top to bottom. The order matters: Render needs Supabase's keys, Vercel needs Render's
URL, and then Render and Supabase both need Vercel's domain. That loop is where people get
stuck.

Roughly 45 minutes, most of it waiting for builds.

---

## 0. Install the new dependencies first

Two were added this release. **`sync.ps1` will fail its build step until you do this.**

```powershell
cd C:\Users\1234k\dev\pitcher\backend
.venv\Scripts\activate
pip install -r requirements.txt

cd C:\Users\1234k\dev\pitcher\frontend
npm install
```

`pyjwt` verifies Supabase's tokens. `@supabase/supabase-js` is the browser client.

---

## 1. Supabase project

Nothing else can be configured until this exists.

1. `supabase.com` → **New project**. Pick the region closest to you (Mumbai or Singapore).
   Save the database password somewhere — you will not need it for this release, but you
   cannot see it again.
2. **SQL Editor → New query** → paste the whole of
   `backend/migrations/001_memory.sql` → **Run**.
   Expect "Success. No rows returned." It is idempotent, so re-running is safe.
3. Verify: **Table Editor** should list eleven tables — `profiles`, `startups`,
   `startup_versions`, `sessions`, `area_facts`, `reports`, `report_scores`, `commitments`,
   `customer_evidence`, `competitors_seen`, `events`. Each should show a green **RLS enabled**
   badge. If any says RLS disabled, the policy block did not run; re-run the migration.

### Keys — copy these somewhere for the next two steps

**Project Settings → API:**

| Value | Goes to |
|---|---|
| Project URL | Render **and** Vercel |
| `anon` `public` key | Render **and** Vercel |
| `service_role` key | **nowhere. Leave it in the dashboard.** |

**Project Settings → API → JWT Settings → JWT Secret:** Render only.

> The `service_role` key bypasses Row Level Security entirely. With a `NEXT_PUBLIC_` prefix it
> would be shipped to every visitor's browser, giving anyone full read and write on every
> founder's data. It has no legitimate use in this release.

---

## 2. Turn on sign-in

**Authentication → Providers.**

**Email** — on by default. Leave "Confirm email" on. This covers both the magic link and the
password option.

**GitHub** — do this one first, it takes two minutes.
1. `github.com/settings/developers` → **New OAuth App**
2. Homepage URL: your Vercel domain (you can edit it later)
3. Authorization callback URL: copy the one Supabase shows on the GitHub provider page — it
   looks like `https://<project>.supabase.co/auth/v1/callback`
4. Paste the Client ID and Client Secret into Supabase, and enable.

**Google** — more steps, worth it because everyone has an account.
1. `console.cloud.google.com` → new project
2. **APIs & Services → OAuth consent screen** → External → fill in app name and your email →
   add yourself as a test user
3. **Credentials → Create credentials → OAuth client ID → Web application**
4. Authorised redirect URI: the same `https://<project>.supabase.co/auth/v1/callback`
5. Paste the Client ID and Secret into Supabase, and enable.

**Skip Apple.** It requires the Apple Developer Program at $99 a year.

**Authentication → URL Configuration:**
- Site URL: `https://<your-vercel-domain>`
- Redirect URLs: add **both**
  - `https://<your-vercel-domain>/auth/callback`
  - `http://localhost:3000/auth/callback`

The localhost entry is what lets you test sign-in on your own machine. Without it the redirect
silently fails.

---

## 3. Test locally before pushing anything

```powershell
cd C:\Users\1234k\dev\pitcher\backend
notepad .env
```

Add:

```
SUPABASE_URL=https://<project>.supabase.co
SUPABASE_ANON_KEY=<anon key>
SUPABASE_JWT_SECRET=<jwt secret>
```

```powershell
cd C:\Users\1234k\dev\pitcher\frontend
notepad .env.local
```

Add:

```
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
```

Run both halves (see `RUN.md`), then:

1. `localhost:3000/login` → **Continue with GitHub** → you should land on `/dashboard`
2. Run a full interview and generate a report
3. **Supabase → Table Editor → `reports`** — there should be a row. Check `startups`,
   `sessions`, `area_facts` and `commitments` too.
4. Open `area_facts` and read the `fact` column. It should be short summaries, **never** a
   sentence you actually typed. If you see your own words, stop and tell me.

If step 3 is empty, nothing below will work either. Fix it here, where the feedback loop is
seconds rather than ten minutes.

---

## 4. Push

```powershell
cd C:\Users\1234k\dev\pitcher
.\sync.ps1 -Message "Memory across sessions: accounts, 11 tables, per-user scoping"
```

It copies, runs 244 backend tests, runs the frontend build, stages by name, checks nothing from
`business/` reached the index, shows you the diff, and asks before pushing.

If it fails at the build step, go back to section 0.

---

## 5. Render — the backend

**Dashboard → your service → Environment.** Add three:

```
SUPABASE_URL        = https://<project>.supabase.co
SUPABASE_ANON_KEY   = <anon key>
SUPABASE_JWT_SECRET = <jwt secret>
```

Save. Render redeploys automatically, 5–10 minutes.

While you are there, if you have not already: **Settings → Instance Type → Starter ($7/mo).**
The free tier sleeps after 15 minutes and the next request takes 30–60 seconds, which reads as
a broken product to anyone you demo to.

Verify when the deploy finishes:

```
https://<service>.onrender.com/health
```

---

## 6. Vercel — the frontend

**Project → Settings → Environment Variables.** Add two:

```
NEXT_PUBLIC_SUPABASE_URL      = https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY = <anon key>
```

> **`NEXT_PUBLIC_` variables are compiled in at build time, not read at runtime.** Adding them
> does nothing to the deployment that is already live. You must **Deployments → ⋯ → Redeploy**
> afterwards. This catches almost everyone once.

---

## 7. Close the loop

Two values could not be set earlier because they did not exist yet.

**Render → Environment:**

```
ALLOWED_ORIGINS = https://<your-vercel-domain>,http://localhost:3000
```

Use the real domain. Last time this was wrong because the deployed domain was
`aiventra-peach.vercel.app`, not `aiventra.vercel.app` — check what the browser address bar
actually says.

**Supabase → Authentication → URL Configuration:** confirm the Site URL and both redirect URLs
match that same domain.

---

## 8. Verify on the live site

In this order, because each step depends on the last:

1. `https://<service>.onrender.com/health` → `"gemini": true`
2. Vercel domain loads, logo goes to the landing page
3. `/login` → **Continue with Google** → lands on `/dashboard`
4. Run a full interview end to end as a signed-in user
5. Report appears, and a row appears in Supabase `reports`
6. **Run a second interview on the same startup.** Then check `startup_versions` — if you
   changed the one-liner you should see `version_no = 2` with `change_kind = pivot`
7. `select count(*) from sessions group by startup_id having count(*) > 1` in the SQL editor

Step 7 is the whole point of this release. It is the question you have not been able to answer
for a month.

Confirm the deployed commit matches:

```powershell
git rev-parse --short HEAD
```

against what Render's dashboard shows.

---

## If something breaks

| Symptom | Cause |
|---|---|
| Build fails on `@supabase/supabase-js` | section 0, `npm install` |
| "Accounts are not set up yet" on `/login` | the two `NEXT_PUBLIC_SUPABASE_*` vars are missing, or Vercel was not redeployed |
| Sign-in redirects then bounces back signed out | redirect URL in Supabase does not exactly match your domain, including `https://` and no trailing slash |
| 401 on `/api/memory/save` | `SUPABASE_JWT_SECRET` wrong or missing on Render |
| 503 "Saving is not configured" | `SUPABASE_URL` or `SUPABASE_ANON_KEY` missing on Render |
| Report works but nothing saves | open the browser console. A warning starting "could not save this run" names the real error |
| Empty tables but no error at all | you were signed out. Saving is skipped silently by design |
| "Cannot reach the API" | `ALLOWED_ORIGINS` does not include your actual Vercel domain |

---

## One thing to write before you ship this

Your privacy answer used to be "we store nothing", and that is no longer true. You now hold
founders' startup profiles, extracted facts, scores and reports.

What is still true, and worth saying in one line on the site and out loud in a session:

> We keep a short summary of each area, never your actual words. The conversation itself is
> never stored. You can delete everything from Settings.

The deletion path exists in the schema (`profiles.deleted_at` plus cascading foreign keys) but
there is no button yet. Build it before you put this in front of a founder who asks — being
asked and not having it is worse than not having been asked.
