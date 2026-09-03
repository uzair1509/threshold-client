-- ===============================================================
-- MIGRATION 2026-09-04 — target grade per subject
--
-- Run in the Supabase SQL editor. Depends on nothing.
--
-- The "My grade" page lets a student pick a target grade for each
-- subject (B, A, A*, …). Guests keep it in localStorage
-- (threshold:targets); signed-in students keep it here and it is
-- reconciled from localStorage on first sign-in, exactly like
-- user_components.
-- ===============================================================

create table if not exists user_targets (
  user_id       uuid not null references auth.users(id) on delete cascade,
  syllabus_code text not null,
  target_grade  text not null check (target_grade in ('a*','a','b','c','d','e')),
  updated_at    timestamptz not null default now(),
  primary key (user_id, syllabus_code)
);

alter table user_targets enable row level security;

-- One policy, all verbs: a row is yours or it doesn't exist to you.
create policy "own targets" on user_targets
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);


-- ---------------------------------------------------------------
-- Fold user_targets into account deletion (extends the function
-- from 2026-09-02 / migrations.sql block 1).
-- ---------------------------------------------------------------

create or replace function delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;

  delete from attempt_topic_losses
    where attempt_id in (select id from attempts where user_id = uid);
  delete from attempts where user_id = uid;
  delete from user_components where user_id = uid;
  delete from user_targets where user_id = uid;
  delete from profiles where id = uid;
end;
$$;

revoke all on function delete_my_account() from public;
grant execute on function delete_my_account() to authenticated;
