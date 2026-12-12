-- Aiventra — the automatic first check of a revenue proof.
-- Run once in the Supabase SQL editor, AFTER 005_screening.sql. Idempotent.
--
-- After a founder uploads a revenue PDF (004), the server reads the file, has
-- Claude read it, and stores what it found (app/proofcheck.py). This migration
-- is where that result is kept and who may see or write it.
--
-- What does not change: only the Aiventra team sets status to 'verified' or
-- 'rejected'. The check never does. It gives the team notes; a person decides.
--
-- Who sees what:
--   founder  -> ai_result and ai_note on their own proof: a short, plain result.
--   team     -> everything, in the revenue_proof_review view below.
--   investor -> nothing here. Only the badge, as before.
-- The detailed notes (which warning signs fired) are kept away from founders on
-- purpose: listing them would teach the next person how to get past them.

-- ---------- 1. the short result the founder sees ----------
alter table revenue_proofs add column if not exists ai_result text
  check (ai_result in ('passed', 'review', 'no_revenue', 'not_proof', 'unreadable'));
alter table revenue_proofs add column if not exists ai_note text;
alter table revenue_proofs add column if not exists ai_checked_at timestamptz;

-- ---------- 2. the detailed notes, for the team only ----------
create table if not exists revenue_proof_checks (
  proof_id    uuid primary key references revenue_proofs(id) on delete cascade,
  -- looks_consistent | needs_review | red_flags | no_revenue_found |
  -- not_revenue_proof | unreadable
  outcome     text  not null,
  hard_flags  jsonb not null default '[]',   -- strong warning signs
  soft_flags  jsonb not null default '[]',   -- reasons a person should look
  info        jsonb not null default '[]',   -- neutral facts
  figures     jsonb not null default '{}',   -- amounts and dates only; no names, no account numbers
  file_facts  jsonb not null default '{}',   -- what the PDF says about itself
  ai_summary  text,                          -- Claude's two sentences; unchecked
  model       text,
  created_at  timestamptz not null default now()
);
-- Row Level Security on, and no policy: nobody signed in through the website
-- can read or write this table. The dashboard can.
alter table revenue_proof_checks enable row level security;
revoke all on revenue_proof_checks from anon, authenticated;

-- ---------- 3. the server's password for storing a result ----------
-- The backend never holds the service_role key (see app/db.py). To store a
-- check's result it calls record_proof_check() below with this value. A founder
-- can call that function too, with their own sign-in, but does not have the
-- value, so cannot write a result for themselves.
--
-- After running this file, copy the value into Render as PROOF_CHECK_SECRET:
--   select value from app_private where key = 'proof_check_secret';
-- To change it later: update the row here, then update Render.
create table if not exists app_private (
  key   text primary key,
  value text not null
);
alter table app_private enable row level security;
revoke all on app_private from anon, authenticated;
insert into app_private (key, value)
values ('proof_check_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;

-- ---------- 4. what only Aiventra may set (replaces the function from 004) ----------
-- Two changes from 004:
--   * a founder's insert cannot carry an ai_ result (it is blanked);
--   * "is this a founder's own request?" now also asks current_user. A founder's
--     request runs as the database role "authenticated". record_proof_check()
--     runs as its owner, so it may update the ai_ columns even though the
--     request that called it was a founder's.
create or replace function guard_revenue_proof() returns trigger as $$
begin
  if coalesce(auth.role(), '') = 'authenticated' and current_user = 'authenticated' then
    if tg_op = 'UPDATE' then
      raise exception 'A proof cannot be changed after it is sent. Send a new one.';
    end if;
    new.user_id       := auth.uid();
    new.method        := 'pdf';
    new.status        := 'pending';
    new.review_note   := null;
    new.reviewed_at   := null;
    new.created_at    := now();
    new.ai_result     := null;
    new.ai_note       := null;
    new.ai_checked_at := null;
    if new.file_path is null or split_part(new.file_path, '/', 1) <> auth.uid()::text then
      raise exception 'The file must be in your own folder.';
    end if;
    if new.startup_id is not null and not is_my_startup(new.startup_id) then
      raise exception 'That startup is not yours.';
    end if;
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.reviewed_at := case when new.status = 'pending' then null else now() end;
  end if;
  return new;
end $$ language plpgsql;

-- ---------- 5. storing a result ----------
-- Returns true when it stored the result, false when there was nothing to do
-- (no such proof for this founder, or it was already checked). A proof is
-- checked once. It touches the ai_ columns and the notes table, nothing else:
-- never status, never the badge.
create or replace function record_proof_check(p_proof uuid, p_secret text, p_result jsonb)
  returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_secret text;
begin
  select value into v_secret from app_private where key = 'proof_check_secret';
  if v_secret is null or p_secret is null or p_secret <> v_secret then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  if coalesce(p_result->>'result', '') not in ('passed', 'review', 'no_revenue', 'not_proof', 'unreadable') then
    raise exception 'Unknown result.' using errcode = '22023';
  end if;

  update revenue_proofs
     set ai_result     = p_result->>'result',
         ai_note       = left(p_result->>'note', 600),
         ai_checked_at = now()
   where id = p_proof
     and user_id = auth.uid()          -- the founder whose sign-in the server is acting with
     and ai_checked_at is null;
  if not found then
    return false;
  end if;

  insert into revenue_proof_checks
    (proof_id, outcome, hard_flags, soft_flags, info, figures, file_facts, ai_summary, model)
  values
    (p_proof,
     left(coalesce(p_result->>'outcome', 'needs_review'), 40),
     coalesce(p_result->'hard', '[]'::jsonb),
     coalesce(p_result->'soft', '[]'::jsonb),
     coalesce(p_result->'info', '[]'::jsonb),
     coalesce(p_result->'figures', '{}'::jsonb),
     coalesce(p_result->'file', '{}'::jsonb),
     left(p_result->>'summary', 600),
     left(p_result->>'model', 80))
  on conflict (proof_id) do nothing;
  return true;
end $$;
revoke all on function record_proof_check(uuid, text, jsonb) from public, anon;
grant execute on function record_proof_check(uuid, text, jsonb) to authenticated;

-- ---------- 6. one place for the team to review ----------
-- Table Editor -> revenue_proof_review. Read the notes, open the PDF in
-- Storage -> revenue-proofs (file_path), then set status in revenue_proofs.
-- security_invoker: it runs as whoever opens it, so the rules above still hold.
create or replace view revenue_proof_review with (security_invoker = true) as
select p.created_at,
       pr.email                as founder_email,
       s.name                  as startup,
       p.file_name,
       p.status,
       c.outcome               as check_outcome,
       c.hard_flags,
       c.soft_flags,
       c.info,
       c.figures,
       c.ai_summary,
       c.file_facts,
       p.ai_note               as shown_to_founder,
       p.review_note,
       p.file_path,
       p.id                    as proof_id
from revenue_proofs p
left join revenue_proof_checks c on c.proof_id = p.id
left join startups s on s.id = p.startup_id
left join profiles pr on pr.id = p.user_id
order by p.created_at desc;
revoke all on revenue_proof_review from anon, authenticated;
