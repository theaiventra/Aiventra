-- Aiventra — open the investor directory to everyone.
-- Run once in the Supabase SQL editor, AFTER 002_marketplace.sql. Idempotent.
--
-- Before: only investors Aiventra had approved could see published startups.
-- Now:    anyone, signed in or not, can see published startups, the founder
--         profiles behind them and the report each one shows. There is no
--         investor approval any more.
--
-- Unchanged: nothing a founder has NOT published is visible to anyone else,
-- and only the founder can change their own profile and listing.
-- Asking for an intro still needs an account, so the founder knows who asked.

-- ---------- reading: published things are public ----------
drop policy if exists investors_read on startup_listings;
drop policy if exists public_read on startup_listings;
create policy public_read on startup_listings for select
  to anon, authenticated
  using (published);

drop policy if exists investors_read on founder_profiles;
drop policy if exists public_read on founder_profiles;
create policy public_read on founder_profiles for select
  to anon, authenticated
  using (has_published_listing(user_id));

drop policy if exists investors_read on reports;
drop policy if exists public_read on reports;
create policy public_read on reports for select
  to anon, authenticated
  using (is_listed_report(id));

-- The signed-out visitor reads through Supabase's anon role.
grant select on startup_listings, founder_profiles, reports to anon;

-- ---------- intros: any signed-in investor, no approval ----------
drop policy if exists investor_insert on intro_requests;
create policy investor_insert on intro_requests for insert
  to authenticated
  with check (
    investor_id = auth.uid()
    and exists (select 1 from investors i where i.user_id = auth.uid())
    and exists (select 1 from startup_listings l
                where l.startup_id = intro_requests.startup_id
                  and l.user_id = intro_requests.founder_id and l.published)
  );
