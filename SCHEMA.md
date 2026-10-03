# Memory across sessions — schema proposal

Not built yet. Review this, then I build it.

Scope: the **input** side only. Outcomes (did they get in, did they raise) and the join
between input and outcome come later — but two cheap hooks are included now, because
retrofitting them means asking founders to remember things they have forgotten.

---

## The one thing I need you to settle

You listed **"customer interviews"** as a must-store. That reads two ways:

- **(a)** the interviews *our AI* conducts with the founder
- **(b)** the customer interviews *the founder* conducts with their own customers

I have designed for **both**, as `sessions` and `customer_evidence`, because (b) is the more
valuable of the two and I do not think you meant to leave it out. A founder who logs "spoke
to 12 final-year students, 8 said they apply to 50+ listings with no reply" has created the
evidence that moves their Problem score from band 3-4 to 7-8. That is the loop that makes
progress visible.

If you only meant (a), say so and I will drop `customer_evidence`.

---

## What is deliberately NOT stored

**Raw transcripts.** Each answer is reduced to a short extracted fact per area, and the raw
wording is discarded once the report is built.

Three reasons. Founders hand you confidential pre-launch strategy, and what you never store
cannot leak. Facts aggregate safely for later cross-founder patterns; transcripts identify
people. And "we keep a short summary, never your words" is a sentence you can say to a
founder who asks, which replaces "we store nothing" without losing their trust.

Reversible: if you later want verbatim quotes in reports, add a `transcripts` table with its
own retention policy. Do not start there.

---

## Tables

### 1. `profiles`
Supabase's `auth.users` owns identity. This is app data keyed to it.

| column | type | why |
|---|---|---|
| `id` | uuid PK → `auth.users.id` | |
| `display_name` | text | |
| `email` | text | duplicated from auth for convenience |
| `created_at` | timestamptz | |
| `allow_aggregate_learning` | boolean default false | **opt-in.** Their data may inform anonymised cross-founder patterns. Default off; asked for explicitly. This is the consent record your client will ask about. |
| `deleted_at` | timestamptz null | soft delete, so a deletion request is one update and a purge job |

### 2. `startups`
A founder may have more than one idea. The container everything hangs off.

| column | type | why |
|---|---|---|
| `id` | uuid PK | |
| `user_id` | uuid → profiles | **every query filters on this.** Rule 1. |
| `name` | text | current name |
| `created_at`, `updated_at` | timestamptz | |
| `archived_at` | timestamptz null | abandoned ideas stay in history rather than vanishing |

### 3. `startup_versions` — *previous versions and pivots*
A snapshot each time the profile materially changes. A pivot is not a separate thing from a
version; it is a version whose change was large, so one table with a label beats two tables.

| column | type | why |
|---|---|---|
| `id` | uuid PK | |
| `startup_id`, `user_id` | uuid | |
| `version_no` | int | 1, 2, 3… |
| `name`, `one_liner`, `industry`, `stage`, `target_customer` | text | the profile as it was |
| `change_kind` | enum `initial \| refinement \| pivot \| rename` | |
| `changed_fields` | text[] | which fields moved, computed on save |
| `pivot_reason` | text | **asked only when `change_kind = pivot`.** The founder states why in their own words. This is the most interesting single field in the schema — a history of why this person changed their mind. |
| `created_at` | timestamptz | |

### 4. `sessions` — *each run of the interview*
Progress over time, and the repeat-usage number you have been missing.

| column | type | why |
|---|---|---|
| `id` | uuid PK | |
| `startup_id`, `user_id` | uuid | |
| `version_id` | uuid → startup_versions | which version of the idea this interviewed |
| `depth` | enum `quick \| full` | |
| `archetype` | text | |
| `started_at`, `completed_at` | timestamptz | `completed_at` null = abandoned |
| `questions_asked` | int | |
| `abandoned_at_question` | int null | **where people quit.** Directly answers whether 34 questions is too many. |
| `finished_early` | boolean | did they press "generate now" rather than going to the end |

### 5. `area_facts` — *the memory itself*
One row per area per session. This is what "the platform remembers" actually means.

| column | type | why |
|---|---|---|
| `id` | uuid PK | |
| `session_id`, `startup_id`, `user_id` | uuid | |
| `area` | text | one of the 15 probe areas |
| `verdict` | enum `answered \| vague \| unclear \| conceded \| dodged` | |
| `fact` | text | the short extracted summary — what we know |
| `probe_count` | int | |
| `volunteered` | boolean | learned from another answer rather than asked |
| `is_unknown` | boolean | derived from verdict = conceded. **Indexed.** See below. |

`is_unknown` earns its own column because the count of unknowns falling over time is the
single best progress metric you have, and it should be one cheap query rather than a scan.

### 6. `reports`

| column | type | why |
|---|---|---|
| `id` | uuid PK | |
| `session_id`, `startup_id`, `user_id` | uuid | |
| `kind` | enum `quick \| full` | |
| `overall` | numeric(3,1) | |
| `headline` | text | |
| `body` | jsonb | the whole report, so an old one renders exactly as it did |
| `created_at` | timestamptz | |

### 7. `report_scores` — *progress over time*
Denormalised from `reports.body` so trends are a query, not a JSON parse.

| column | type | why |
|---|---|---|
| `report_id`, `startup_id`, `user_id` | uuid | |
| `category` | text | one of the 13 |
| `score` | numeric(3,1) | |
| `band` | text | `3-4` |
| `confidence` | enum | |

Band transitions are the readable progress signal: *"Problem moved from 3-4 to 5-6."* A
score going 4.1 → 4.4 is noise; a band change is real.

### 8. `commitments` — *my strongest addition*
The report's next steps, stored, so the next session can open with them.

| column | type | why |
|---|---|---|
| `id` | uuid PK | |
| `report_id`, `startup_id`, `user_id` | uuid | |
| `text` | text | "Speak to ten students outside your own course" |
| `status` | enum `open \| done \| abandoned` default open | |
| `asked_at`, `resolved_at` | timestamptz null | |

Why this matters more than it looks: *"Last time you said you would speak to ten students.
Did you?"* is something no chatbot can ever ask, it is the whole accountability
differentiator, and it is the cheapest retention mechanism available. It is also an outcome
signal in disguise — a founder who completes commitments is a founder who acts.

### 9. `customer_evidence` — *the founder's own research*
Depends on your answer to the question at the top.

| column | type | why |
|---|---|---|
| `id` | uuid PK | |
| `startup_id`, `user_id` | uuid | |
| `method` | enum `conversation \| survey \| observation \| other` | |
| `who` | text | "final-year CSE students, not my own course" |
| `count` | int | how many people |
| `what_they_learned` | text | in the founder's words |
| `surprised_them` | text | optional, and the most useful field here |
| `collected_at`, `created_at` | timestamptz | |

This is the table that lets the Problem score rise honestly, because the evidence is logged
rather than asserted.

### 10. `competitors_seen`
Light. Lets a later session say *"a competitor has appeared since we last spoke."*

| column | type | why |
|---|---|---|
| `startup_id`, `user_id` | uuid | |
| `name`, `kind`, `url` | text | |
| `first_seen_report_id`, `last_seen_report_id` | uuid | |

### 11. `events`
Thin telemetry. Event name, path, timestamp, user id. **No PII in the payload** — same rule
as ResumeForge. This is how you learn that people abandon at question 26.

---

## The two outcome hooks worth adding now

Not the full outcome loop, just the two fields that are painful to backfill:

- `startups.preparing_for` (text) and `startups.deadline_on` (date) — *"V-NEST panel, 14
  November."* Asked once, at report time.
- `sessions.trigger` (enum `first_time | before_deadline | after_feedback | checking_progress
  | other`) — why they came back. One tap, and it is the most informative single field about
  whether this is a recurring need or an episodic one, which is the open question in your
  market research.

---

## Security, non-negotiable

Every table carries `user_id` and **Row Level Security is on**, with a policy of
`user_id = auth.uid()` for select, insert, update and delete. The database refuses a
cross-user read even if the Python has a bug. Engineering rule 1 came from exactly that bug,
so the database enforces it rather than trusting me.

The `service_role` key lives only on Render. The frontend gets the `anon` key. A
`NEXT_PUBLIC_` prefix on the former would ship full database access to every visitor.

---

## What stays as it is

The backend stays stateless for the interview itself — the client still holds the live
transcript and the server still computes without storing. Persistence happens at two moments
only: when a report is generated, and when a profile changes. Auth is a JWT verified per
request, with no session table. So cold starts, the privacy story for the live conversation,
and rule 1 all survive.

---

## Metrics this makes queryable

| Question | How |
|---|---|
| **Has anyone used this twice?** | `count(sessions) group by startup_id having count > 1` |
| Did their readiness improve? | `report_scores` where category = readiness, ordered by date |
| Which areas improved? | band transitions between consecutive reports |
| Are they closing their gaps? | count of `area_facts.is_unknown` over time |
| Do they act on advice? | `commitments` where status = done |
| Where do people quit? | `sessions.abandoned_at_question` distribution |
| Is the need recurring or episodic? | `sessions.trigger` distribution, and gaps between sessions |
| Is my rubric calibrated? | needs outcomes — deferred, hooks in place |

The first row is the question that has been blocking you for a month. Everything else is
secondary to making that one answerable.
