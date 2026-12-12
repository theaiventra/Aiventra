-- Aiventra — the screening checklist.
-- Run once in the Supabase SQL editor, AFTER 004_revenue_proofs.sql. Idempotent.
--
-- Each full report now carries a yes/no checklist (app/screening.py). The whole
-- checklist, with the founder's quoted words, lives inside reports.body like the
-- rest of the report. This table is the denormalised copy, so "how many founders
-- have a paying customer" or "did this startup's checklist improve" is a query,
-- not a JSON parse.
--
-- What is deliberately NOT here: the founder's words. Only the question id, the
-- answer and the points are stored, in keeping with rule 2 of 001_memory.sql.
--
-- These rows are also the first input for any later model trained on outcomes.
-- That use needs profiles.allow_aggregate_learning = true for the founder; this
-- table does not change that rule.

create table if not exists screening_answers (
  id                uuid primary key default gen_random_uuid(),
  report_id         uuid not null references reports(id) on delete cascade,
  startup_id        uuid not null references startups(id) on delete cascade,
  user_id           uuid not null references auth.users(id) on delete cascade,
  -- Scores from different versions of the checklist are not comparable.
  checklist_version text not null,
  item_id           text not null,          -- e.g. 'N2'
  area              text not null,          -- e.g. 'Need'
  answer            text not null check (answer in ('yes', 'no', 'not_asked', 'not_checked')),
  weight            int  not null,
  points            int  not null default 0,
  created_at        timestamptz not null default now(),
  unique (report_id, item_id)
);
create index if not exists screening_startup_idx on screening_answers(startup_id, item_id, created_at);
create index if not exists screening_item_idx on screening_answers(checklist_version, item_id, answer);

-- ---------- Row Level Security ----------
-- Own rows only, the same rule as every table in 001. A published report is
-- public through reports.body; this table never is.
alter table screening_answers enable row level security;
drop policy if exists own_rows on screening_answers;
create policy own_rows on screening_answers
  using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on screening_answers from anon;

-- ---------- one line per report ----------
-- security_invoker: the view runs as the caller, so the policy above still applies.
create or replace view screening_scores with (security_invoker = true) as
select report_id, startup_id, user_id, checklist_version,
       sum(points)  filter (where answer in ('yes', 'no')) as earned,
       sum(weight)  filter (where answer in ('yes', 'no')) as possible,
       round(10.0 * sum(points) filter (where answer in ('yes', 'no'))
             / nullif(sum(weight) filter (where answer in ('yes', 'no')), 0), 1) as score,
       count(*) filter (where answer = 'yes')       as yes_count,
       count(*) filter (where answer = 'no')        as no_count,
       count(*) filter (where answer = 'not_asked') as not_asked_count,
       min(created_at) as created_at
from screening_answers
group by report_id, startup_id, user_id, checklist_version;
