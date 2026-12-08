-- Aiventra — "Verify your payments".
-- Run once in the Supabase SQL editor, AFTER 003_open_directory.sql. Idempotent.
--
-- A founder uploads proof of revenue (a PDF: bank statement or payment-gateway
-- report). The Aiventra team opens it, then sets status to 'verified' or
-- 'rejected' in the Table Editor. 'verified' turns on "Revenue verified" on
-- that founder's listing automatically; nothing else has to be touched.
--
-- Who can see the file: the founder who uploaded it, and the Aiventra team in
-- the dashboard. Never investors, never anyone else. Investors only ever see
-- the badge.
--
-- Razorpay will be a second way to send proof (method = 'razorpay'); the
-- column is here so it needs no new table later.

-- ---------- the private bucket: PDFs only, 10 MB at most ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('revenue-proofs', 'revenue-proofs', false, 10485760, array['application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = 10485760, allowed_mime_types = array['application/pdf'];

-- A founder may put files only in their own folder ("<their user id>/...") and
-- read only their own. No update or delete: what was sent for review stays.
drop policy if exists "revenue proofs: upload own" on storage.objects;
create policy "revenue proofs: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'revenue-proofs' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "revenue proofs: read own" on storage.objects;
create policy "revenue proofs: read own" on storage.objects for select to authenticated
  using (bucket_id = 'revenue-proofs' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- one row per proof sent ----------
create table if not exists revenue_proofs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  -- the startup it is for; null means all of this founder's startups
  startup_id   uuid references startups(id) on delete cascade,
  method       text not null default 'pdf' check (method in ('pdf', 'razorpay')),
  file_path    text,              -- inside the revenue-proofs bucket
  file_name    text,              -- what the founder called it
  size_bytes   int,
  status       text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  review_note  text,              -- shown to the founder, e.g. why it was rejected
  reviewed_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists revenue_proofs_user_idx on revenue_proofs(user_id, created_at desc);

-- ---------- what only Aiventra may set ----------
-- A founder's request carries role "authenticated"; the dashboard does not.
create or replace function guard_revenue_proof() returns trigger as $$
begin
  if coalesce(auth.role(), '') = 'authenticated' then
    if tg_op = 'UPDATE' then
      raise exception 'A proof cannot be changed after it is sent. Send a new one.';
    end if;
    new.user_id     := auth.uid();
    new.method      := 'pdf';
    new.status      := 'pending';
    new.review_note := null;
    new.reviewed_at := null;
    new.created_at  := now();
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
drop trigger if exists revenue_proofs_guard on revenue_proofs;
create trigger revenue_proofs_guard before insert or update on revenue_proofs
  for each row execute function guard_revenue_proof();

-- ---------- the badge follows the review ----------
create or replace function has_verified_proof(uid uuid, sid uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from revenue_proofs
                 where user_id = uid and status = 'verified'
                   and (startup_id is null or startup_id = sid));
$$;

-- When the team marks a proof verified (or takes it back), update the
-- founder's listings to match.
create or replace function sync_traction_verified() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  update startup_listings l
     set traction_verified = has_verified_proof(l.user_id, l.startup_id)
   where l.user_id = new.user_id
     and (new.startup_id is null or l.startup_id = new.startup_id);
  return null;
end $$;
drop trigger if exists revenue_proofs_sync on revenue_proofs;
create trigger revenue_proofs_sync after update of status on revenue_proofs
  for each row execute function sync_traction_verified();

-- A listing created after the proof was verified starts out verified. A
-- founder still cannot switch the badge on or off themselves.
create or replace function guard_listing_verified() returns trigger as $$
begin
  if coalesce(auth.role(), '') = 'authenticated' then
    if tg_op = 'INSERT' then
      new.traction_verified := has_verified_proof(new.user_id, new.startup_id);
    else
      new.traction_verified := old.traction_verified;
    end if;
  end if;
  if new.published and (tg_op = 'INSERT' or not old.published) then
    new.published_at := now();
  end if;
  return new;
end $$ language plpgsql;

-- ---------- Row Level Security ----------
alter table revenue_proofs enable row level security;

drop policy if exists own_read on revenue_proofs;
create policy own_read on revenue_proofs for select to authenticated
  using (user_id = auth.uid());

drop policy if exists own_insert on revenue_proofs;
create policy own_insert on revenue_proofs for insert to authenticated
  with check (user_id = auth.uid());

revoke all on revenue_proofs from anon;
revoke update, delete on revenue_proofs from authenticated;
grant select, insert on revenue_proofs to authenticated;
