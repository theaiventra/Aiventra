-- Aiventra — memory across sessions.
-- Run once in the Supabase SQL editor. Idempotent: safe to re-run.
--
-- Two rules shape every table here:
--   1. Every row carries user_id, and Row Level Security enforces
--      user_id = auth.uid(). The database refuses a cross-user read even if the
--      application has a bug. Engineering rule 1 came from exactly that bug, so
--      it is not left to the application to get right.
--   2. No raw transcripts. Each answer is reduced to a short fact per area and
--      the wording is discarded. What is never stored cannot leak.

-- ---------- enums ----------
do $$ begin
  create type change_kind as enum ('initial', 'refinement', 'pivot', 'rename');
exception when duplicate_object then null; end $$;

do $$ begin
  create type depth_kind as enum ('quick', 'full');
exception when duplicate_object then null; end $$;

do $$ begin
  create type verdict_kind as enum ('answered', 'vague', 'unclear', 'conceded', 'dodged');
exception when duplicate_object then null; end $$;

do $$ begin
  create type commitment_status as enum ('open', 'done', 'abandoned');
exception when duplicate_object then null; end $$;

do $$ begin
  create type evidence_method as enum ('conversation', 'survey', 'observation', 'other');
exception when duplicate_object then null; end $$;

do $$ begin
  create type session_trigger as enum
    ('first_time', 'before_deadline', 'after_feedback', 'checking_progress', 'other');
exception when duplicate_object then null; end $$;

-- ---------- 1. profiles ----------
create table if not exists profiles (
  id                       uuid primary key references auth.users(id) on delete cascade,
  display_name             text,
  email                    text,
  -- Opt-in, default off. Their data may inform anonymised cross-founder
  -- patterns only if they say yes. This column IS the consent record.
  allow_aggregate_learning boolean     not null default false,
  created_at               timestamptz not null default now(),
  deleted_at               timestamptz
);

-- ---------- 2. startups ----------
create table if not exists startups (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  name           text not null,
  -- Outcome hooks. Cheap now, painful to backfill later because founders forget.
  preparing_for  text,
  deadline_on    date,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  archived_at    timestamptz
);
create index if not exists startups_user_idx on startups(user_id, created_at desc);

-- ---------- 3. startup_versions : previous versions AND pivots ----------
-- A pivot is not a different thing from a version; it is a version whose change
-- was large. One table with a label beats two tables that drift apart.
create table if not exists startup_versions (
  id              uuid primary key default gen_random_uuid(),
  startup_id      uuid not null references startups(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  version_no      int  not null,
  name            text not null,
  one_liner       text not null,
  industry        text,
  stage           text,
  target_customer text,
  change_kind     change_kind not null default 'initial',
  changed_fields  text[]      not null default '{}',
  -- Asked only on a pivot. The most interesting single field in the schema:
  -- a history of why this founder changed their mind, in their own words.
  pivot_reason    text,
  created_at      timestamptz not null default now(),
  unique (startup_id, version_no)
);
create index if not exists versions_startup_idx on startup_versions(startup_id, version_no desc);

-- ---------- 4. sessions : each run of the interview ----------
create table if not exists sessions (
  id                   uuid primary key default gen_random_uuid(),
  startup_id           uuid not null references startups(id) on delete cascade,
  user_id              uuid not null references auth.users(id) on delete cascade,
  version_id           uuid references startup_versions(id) on delete set null,
  depth                depth_kind not null default 'full',
  archetype            text not null default 'seed_vc',
  trigger              session_trigger,
  started_at           timestamptz not null default now(),
  completed_at         timestamptz,
  questions_asked      int not null default 0,
  -- Where people quit. Answers directly whether 34 questions is too many.
  abandoned_at_question int,
  finished_early       boolean not null default false
);
create index if not exists sessions_startup_idx on sessions(startup_id, started_at desc);
create index if not exists sessions_user_idx on sessions(user_id, started_at desc);

-- ---------- 5. area_facts : the memory itself ----------
create table if not exists area_facts (
  id           uuid primary key default gen_random_uuid(),
  session_id   uuid not null references sessions(id) on delete cascade,
  startup_id   uuid not null references startups(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  area         text not null,
  verdict      verdict_kind,
  fact         text,
  probe_count  int not null default 0,
  volunteered  boolean not null default false,
  -- Indexed on purpose: the count of unknowns falling over time is the single
  -- best progress metric available, and it should be one cheap query.
  is_unknown   boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists facts_session_idx on area_facts(session_id);
create index if not exists facts_unknown_idx on area_facts(startup_id, is_unknown);

-- ---------- 6. reports ----------
create table if not exists reports (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid references sessions(id) on delete set null,
  startup_id uuid not null references startups(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  kind       depth_kind  not null default 'full',
  overall    numeric(3,1),
  headline   text,
  -- The whole report, so an old one renders exactly as it did even after the
  -- report format changes.
  body       jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists reports_startup_idx on reports(startup_id, created_at desc);

-- ---------- 7. report_scores : progress over time ----------
-- Denormalised from reports.body so a trend is a query, not a JSON parse.
create table if not exists report_scores (
  id         uuid primary key default gen_random_uuid(),
  report_id  uuid not null references reports(id) on delete cascade,
  startup_id uuid not null references startups(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  category   text not null,
  score      numeric(3,1) not null,
  band       text,
  confidence text,
  created_at timestamptz not null default now()
);
create index if not exists scores_trend_idx on report_scores(startup_id, category, created_at);

-- ---------- 8. commitments ----------
-- "Last time you said you would speak to ten students. Did you?"
-- No chatbot can ask that. It is the accountability differentiator and the
-- cheapest retention mechanism available.
create table if not exists commitments (
  id          uuid primary key default gen_random_uuid(),
  report_id   uuid references reports(id) on delete set null,
  startup_id  uuid not null references startups(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  text        text not null,
  status      commitment_status not null default 'open',
  asked_at    timestamptz,
  resolved_at timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists commitments_open_idx on commitments(startup_id, status);

-- ---------- 9. customer_evidence : the founder's own research ----------
create table if not exists customer_evidence (
  id                 uuid primary key default gen_random_uuid(),
  startup_id         uuid not null references startups(id) on delete cascade,
  user_id            uuid not null references auth.users(id) on delete cascade,
  method             evidence_method not null default 'conversation',
  who                text,
  count              int,
  what_they_learned  text,
  -- The most useful field here. What contradicted their expectation is worth
  -- more than what confirmed it.
  surprised_them     text,
  collected_at       date,
  created_at         timestamptz not null default now()
);
create index if not exists evidence_startup_idx on customer_evidence(startup_id, collected_at desc);

-- ---------- 10. competitors_seen ----------
create table if not exists competitors_seen (
  id                    uuid primary key default gen_random_uuid(),
  startup_id            uuid not null references startups(id) on delete cascade,
  user_id               uuid not null references auth.users(id) on delete cascade,
  name                  text not null,
  kind                  text,
  url                   text,
  first_seen_report_id  uuid references reports(id) on delete set null,
  last_seen_report_id   uuid references reports(id) on delete set null,
  created_at            timestamptz not null default now(),
  unique (startup_id, name)
);

-- ---------- 11. events : thin telemetry, no PII in the payload ----------
create table if not exists events (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references auth.users(id) on delete cascade,
  name       text not null,
  path       text,
  created_at timestamptz not null default now()
);
create index if not exists events_name_idx on events(name, created_at desc);

-- ---------- updated_at ----------
create or replace function touch_updated_at() returns trigger as $$
begin new.updated_at = now(); return new; end $$ language plpgsql;

drop trigger if exists startups_touch on startups;
create trigger startups_touch before update on startups
  for each row execute function touch_updated_at();

-- ---------- Row Level Security ----------
-- Everything below exists so that a bug in the application cannot leak one
-- founder's business to another. The database is the last line, not the first.
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','startups','startup_versions','sessions','area_facts','reports',
    'report_scores','commitments','customer_evidence','competitors_seen','events'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists own_rows on %I', t);
    if t = 'profiles' then
      execute format($f$create policy own_rows on %I
        using (id = auth.uid()) with check (id = auth.uid())$f$, t);
    else
      execute format($f$create policy own_rows on %I
        using (user_id = auth.uid()) with check (user_id = auth.uid())$f$, t);
    end if;
  end loop;
end $$;

-- A profile row for each new signup, so the app never has to create one.
create or replace function handle_new_user() returns trigger
  security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$ language plpgsql;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();
