-- Aiventra — founder profiles, startup listings and the investor side.
-- Run once in the Supabase SQL editor, AFTER 001_memory.sql. Idempotent.
--
-- What this adds:
--   founder_profiles   one per founder: background, commitment, why them
--   startup_listings   one per startup: the profile investors see, plus which
--                      report they see. Nothing is visible until the founder
--                      sets published = true.
--   investors          one per investor account. approved is set by Aiventra
--                      only (table editor or SQL), never by the investor.
--   intro_requests     an approved investor asking to meet a listed startup
--
-- Who can read what (enforced by the database, not the app):
--   founder            everything of their own
--   approved investor  published listings, the founder profiles behind them,
--                      and the one report each listing points at
--   anyone else        nothing

-- ---------- enums ----------
do $$ begin
  create type founder_commitment as enum ('full_time', 'part_time', 'student');
exception when duplicate_object then null; end $$;

-- ---------- founder_profiles ----------
create table if not exists founder_profiles (
  user_id          uuid primary key references auth.users(id) on delete cascade,
  full_name        text not null default '',
  photo_url        text,
  role             text,               -- "Founder & CEO"
  city             text,
  linkedin_url     text,
  education        text,               -- "B.Tech CSE, VIT Chennai, 2029"
  experience       text,               -- work and projects
  previous_startups text,              -- what they built before and what happened
  years_in_domain  int,
  commitment       founder_commitment,
  graduation_year  int,
  why_me           text,               -- why this founder for this problem
  skills           text[] not null default '{}',   -- tech, product, sales, design, domain
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ---------- startup_listings ----------
create table if not exists startup_listings (
  startup_id        uuid primary key references startups(id) on delete cascade,
  user_id           uuid not null references auth.users(id) on delete cascade,
  -- which report investors see. Moves to the newest full report on every re-run.
  report_id         uuid references reports(id) on delete set null,
  published         boolean not null default false,
  published_at      timestamptz,

  -- basics
  name              text not null default '',
  one_liner         text,
  logo_url          text,
  website           text,
  sector            text,
  business_type     text,              -- B2B, B2C, D2C, marketplace, B2B2C
  stage             text,              -- idea, mvp, revenue
  founded_on        date,
  legal_status      text,              -- pvt_ltd, llp, partnership, not_registered
  dpiit_recognised  boolean not null default false,
  city              text,

  -- the story
  problem           text,
  solution          text,
  target_customer   text,
  why_now           text,

  -- product
  demo_url          text,
  deck_url          text,
  product_status    text,              -- what is actually live

  -- traction. Self-reported unless Aiventra has checked it.
  users_count       int,
  paying_customers  int,
  monthly_revenue_inr numeric(14,2),
  growth_note       text,
  traction_verified boolean not null default false,   -- set by Aiventra only

  -- business model
  revenue_model     text,
  pricing           text,

  -- team
  team_size         int,
  cofounders        text,              -- names, roles, who is full-time
  advisors          text,

  -- fundraising
  raising           boolean not null default false,
  raise_amount_inr  numeric(14,2),
  instrument        text,              -- equity, convertible_note, isafe, grant, undecided
  use_of_funds      text,
  raised_so_far_inr numeric(14,2),
  current_investors text,
  grants            text,
  asks              text,              -- what they want beyond money

  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists listings_published_idx on startup_listings(published, updated_at desc);
create index if not exists listings_user_idx on startup_listings(user_id);

-- ---------- investors ----------
create table if not exists investors (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  full_name     text not null default '',
  firm          text,
  role          text,                  -- "Partner", "Angel"
  investor_type text,                  -- angel, vc, angel_network, incubator, cvc, family_office
  linkedin_url  text,
  contact_email text,
  sectors       text[] not null default '{}',
  stages        text[] not null default '{}',
  ticket_size   text,                  -- "₹5–25 lakh"
  -- Set by Aiventra after checking who they are. The investor cannot set it;
  -- the trigger below puts it back if they try.
  approved      boolean not null default false,
  approved_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------- intro_requests ----------
create table if not exists intro_requests (
  id           uuid primary key default gen_random_uuid(),
  investor_id  uuid not null references auth.users(id) on delete cascade,
  startup_id   uuid not null references startups(id) on delete cascade,
  founder_id   uuid not null references auth.users(id) on delete cascade,
  message      text,
  created_at   timestamptz not null default now(),
  unique (investor_id, startup_id)
);
create index if not exists intros_founder_idx on intro_requests(founder_id, created_at desc);

-- ---------- updated_at ----------
drop trigger if exists founder_profiles_touch on founder_profiles;
create trigger founder_profiles_touch before update on founder_profiles
  for each row execute function touch_updated_at();
drop trigger if exists startup_listings_touch on startup_listings;
create trigger startup_listings_touch before update on startup_listings
  for each row execute function touch_updated_at();
drop trigger if exists investors_touch on investors;
create trigger investors_touch before update on investors
  for each row execute function touch_updated_at();

-- ---------- fields only Aiventra may set ----------
-- A signed-in user's request carries role "authenticated". The Supabase
-- dashboard and SQL editor do not, so you can still approve and verify there.
create or replace function guard_investor_approval() returns trigger as $$
begin
  if coalesce(auth.role(), '') = 'authenticated' then
    if tg_op = 'INSERT' then
      new.approved := false; new.approved_at := null;
    else
      new.approved := old.approved; new.approved_at := old.approved_at;
    end if;
  elsif new.approved and (tg_op = 'INSERT' or not old.approved) then
    new.approved_at := now();
  end if;
  return new;
end $$ language plpgsql;
drop trigger if exists investors_guard on investors;
create trigger investors_guard before insert or update on investors
  for each row execute function guard_investor_approval();

create or replace function guard_listing_verified() returns trigger as $$
begin
  if coalesce(auth.role(), '') = 'authenticated' then
    if tg_op = 'INSERT' then
      new.traction_verified := false;
    else
      new.traction_verified := old.traction_verified;
    end if;
  end if;
  if new.published and (tg_op = 'INSERT' or not old.published) then
    new.published_at := now();
  end if;
  return new;
end $$ language plpgsql;
drop trigger if exists listings_guard on startup_listings;
create trigger listings_guard before insert or update on startup_listings
  for each row execute function guard_listing_verified();

-- ---------- helpers for the policies ----------
-- security definer so a policy can ask these questions without the tables'
-- own policies getting in the way (and without recursion).
create or replace function is_approved_investor() returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from investors where user_id = auth.uid() and approved);
$$;

create or replace function has_published_listing(uid uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from startup_listings where user_id = uid and published);
$$;

create or replace function is_listed_report(rid uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from startup_listings where report_id = rid and published);
$$;

create or replace function is_my_startup(sid uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from startups where id = sid and user_id = auth.uid());
$$;

create or replace function is_my_report_for(rid uuid, sid uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select rid is null or exists (select 1 from reports
                                where id = rid and startup_id = sid and user_id = auth.uid());
$$;

create or replace function asked_me_for_intro(inv uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from intro_requests
                 where investor_id = inv and founder_id = auth.uid());
$$;

-- ---------- Row Level Security ----------
alter table founder_profiles enable row level security;
alter table startup_listings enable row level security;
alter table investors        enable row level security;
alter table intro_requests   enable row level security;

-- founder_profiles
drop policy if exists own_rows on founder_profiles;
create policy own_rows on founder_profiles
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists investors_read on founder_profiles;
create policy investors_read on founder_profiles for select
  using (is_approved_investor() and has_published_listing(user_id));

-- startup_listings: the owner, only for a startup that is theirs, and only
-- pointing at a report of that same startup. Without the last check a founder
-- could aim their listing at someone else's report and publish it.
drop policy if exists own_rows on startup_listings;
create policy own_rows on startup_listings
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and is_my_startup(startup_id)
              and is_my_report_for(report_id, startup_id));
drop policy if exists investors_read on startup_listings;
create policy investors_read on startup_listings for select
  using (published and is_approved_investor());

-- reports (table from 001): investors may read the one report a listing shows
drop policy if exists investors_read on reports;
create policy investors_read on reports for select
  using (is_approved_investor() and is_listed_report(id));

-- investors: their own row, plus founders an investor has asked to meet
drop policy if exists own_rows on investors;
create policy own_rows on investors
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists founders_read on investors;
create policy founders_read on investors for select
  using (asked_me_for_intro(user_id));

-- intro_requests: an approved investor writes one to a published listing;
-- both sides can read theirs.
drop policy if exists investor_insert on intro_requests;
create policy investor_insert on intro_requests for insert
  with check (
    investor_id = auth.uid() and is_approved_investor()
    and exists (select 1 from startup_listings l
                where l.startup_id = intro_requests.startup_id
                  and l.user_id = intro_requests.founder_id and l.published)
  );
drop policy if exists investor_read on intro_requests;
create policy investor_read on intro_requests for select
  using (investor_id = auth.uid());
drop policy if exists founder_read on intro_requests;
create policy founder_read on intro_requests for select
  using (founder_id = auth.uid());
