-- ===============================================================
-- MIGRATION 2026-09-05 — self-hosted analytics
--
-- Run in the Supabase SQL editor. Depends on nothing.
--
-- One append-only table the client inserts into directly (no
-- analytics library, no third-party service). utm_* columns capture
-- first-touch attribution for the visit; metadata carries whatever
-- else is specific to one event (e.g. a syllabus code).
--
-- Anyone (including a logged-out visitor) can INSERT a row — that's
-- how page_view works before a session exists. Nobody can SELECT
-- through the anon/authenticated roles: only the table owner (the
-- Supabase dashboard / SQL editor, or service_role) can read it back,
-- which is what keeps this from doubling as a way for one user to
-- read another's activity.
-- ===============================================================

create table if not exists events (
  id            serial primary key,
  event_name    text not null,
  utm_source    text,
  utm_medium    text,
  utm_campaign  text,
  metadata      jsonb,
  created_at    timestamptz not null default now()
);

create index if not exists events_event_name_created_at_idx
  on events (event_name, created_at desc);

alter table events enable row level security;

create policy "anyone can insert events" on events
  for insert
  with check (true);

-- No select policy on purpose — see note above.

-- ---------------------------------------------------------------
-- signups_by_source — completed signups by first-touch utm_source,
-- rolled up over the last 7 and 30 days. Query it directly from the
-- table editor or SQL editor.
-- ---------------------------------------------------------------

create or replace view signups_by_source as
select
  coalesce(utm_source, '(none)') as utm_source,
  count(*) filter (
    where created_at >= now() - interval '7 days'
  ) as signups_last_7_days,
  count(*) filter (
    where created_at >= now() - interval '30 days'
  ) as signups_last_30_days
from events
where event_name = 'signup_completed'
group by utm_source
order by signups_last_30_days desc;
