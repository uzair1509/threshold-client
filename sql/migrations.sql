-- ===============================================================
-- THRESHOLD — remaining migrations
--
-- Run each block separately in the Supabase SQL editor. They're
-- ordered so nothing depends on something later.
--
-- Blocks 1-2 are needed for the code in this batch.
-- Blocks 3-5 are for features you haven't built yet — run them when
-- you get there, not now.
-- ===============================================================


-- ---------------------------------------------------------------
-- 1. Account deletion (needed by the privacy page)
--
-- A student has to be able to delete what you hold on them. Doing it
-- as a security-definer function means one call cleans up everything
-- without exposing table-level deletes.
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

  -- Order matters: children before parents.
  delete from attempt_topic_losses
    where attempt_id in (select id from attempts where user_id = uid);
  delete from attempts where user_id = uid;
  delete from user_components where user_id = uid;
  delete from profiles where id = uid;
  -- auth.users row is removed by Supabase when the account is deleted
  -- from the dashboard; this clears everything Threshold itself holds.
end;
$$;

revoke all on function delete_my_account() from public;
grant execute on function delete_my_account() to authenticated;


-- ---------------------------------------------------------------
-- 2. Topic seeding — 9709 Paper 3, 4, 5, 6
--
-- You already have 1.1-1.8 mapped to Paper 1. This adds the rest of
-- Maths. Check each against the current syllabus before trusting it;
-- Cambridge renumbers occasionally.
--
-- Paper 2 examines a SUBSET of Paper 3 content, so P2 gets mapped to
-- the same topics rather than its own set.
-- ---------------------------------------------------------------

insert into topics (syllabus_code, name, syllabus_ref) values
  ('9709', 'Algebra',                      '3.1'),
  ('9709', 'Logarithmic and exponential functions', '3.2'),
  ('9709', 'Trigonometry',                 '3.3'),
  ('9709', 'Differentiation',              '3.4'),
  ('9709', 'Integration',                  '3.5'),
  ('9709', 'Numerical solution of equations', '3.7'),
  ('9709', 'Differential equations',       '3.8'),
  ('9709', 'Complex numbers',              '3.9'),
  ('9709', 'Forces and equilibrium',       '4.1'),
  ('9709', 'Kinematics of motion in a straight line', '4.2'),
  ('9709', 'Momentum',                     '4.3'),
  ('9709', 'Newton''s laws of motion',     '4.4'),
  ('9709', 'Energy, work and power',       '4.5'),
  ('9709', 'Representation of data',       '5.1'),
  ('9709', 'Permutations and combinations','5.2'),
  ('9709', 'Probability',                  '5.3'),
  ('9709', 'Discrete random variables',    '5.4'),
  ('9709', 'The normal distribution',      '5.5'),
  ('9709', 'The Poisson distribution',     '6.1'),
  ('9709', 'Linear combinations of random variables', '6.2'),
  ('9709', 'Continuous random variables',  '6.3'),
  ('9709', 'Sampling and estimation',      '6.4'),
  ('9709', 'Hypothesis tests',             '6.5')
on conflict do nothing;

-- Map each to its paper: section number = paper number.
insert into topic_components (topic_id, paper_number, syllabus_code)
select id, split_part(syllabus_ref, '.', 1)::smallint, syllabus_code
from topics
where syllabus_code = '9709'
on conflict do nothing;

-- Paper 2 covers a subset of Paper 3.
insert into topic_components (topic_id, paper_number, syllabus_code)
select id, 2, syllabus_code
from topics
where syllabus_code = '9709'
  and syllabus_ref in ('3.1', '3.2', '3.3', '3.4', '3.5', '3.7')
on conflict do nothing;

-- Check it landed:
--   select t.syllabus_ref, t.name, tc.paper_number
--   from topics t join topic_components tc on tc.topic_id = t.id
--   where t.syllabus_code = '9709'
--   order by tc.paper_number, t.syllabus_ref;


-- ---------------------------------------------------------------
-- 3. Examiner notes  (run when you start Part 2.3)
-- ---------------------------------------------------------------

create table if not exists examiner_notes (
  id             serial primary key,
  syllabus_code  text not null,
  paper_number   smallint not null,
  topic_id       bigint references topics(id) on delete set null,
  note           text not null,
  source_session text,
  created_at     timestamptz default now()
);

create index if not exists examiner_notes_by_paper
  on examiner_notes (syllabus_code, paper_number);

alter table examiner_notes enable row level security;

create policy "examiner_notes readable by all"
  on examiner_notes for select using (true);


-- ---------------------------------------------------------------
-- 4. Books  (run when you start Part 4)
-- ---------------------------------------------------------------

create table if not exists book_requests (
  id            serial primary key,
  user_id       uuid not null references auth.users(id) on delete cascade,
  syllabus_code text,
  title         text not null,
  city          text not null,
  note          text,
  status        text not null default 'open'
                check (status in ('open','matched','sent','closed')),
  created_at    timestamptz default now()
);

create table if not exists book_offers (
  id            serial primary key,
  user_id       uuid not null references auth.users(id) on delete cascade,
  syllabus_code text,
  title         text not null,
  condition     text check (condition in ('new','good','worn')),
  city          text not null,
  status        text not null default 'available'
                check (status in ('available','reserved','sent')),
  created_at    timestamptz default now()
);

alter table book_requests enable row level security;
alter table book_offers   enable row level security;

-- Requests stay private: a student asking for a textbook they can't
-- afford shouldn't have that visible to everyone.
create policy "own book requests" on book_requests
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Offers are public so people can browse what's available, but only
-- the owner can create or change one.
create policy "book offers readable by all" on book_offers
  for select using (true);
create policy "insert own book offers" on book_offers
  for insert with check (auth.uid() = user_id);
create policy "update own book offers" on book_offers
  for update using (auth.uid() = user_id);


-- ---------------------------------------------------------------
-- 5. Tutoring  (run when you start Part 5)
--
-- Note the default status and the read policy: a tutor who signs up is
-- INVISIBLE until you approve them. The vetting step is enforced by the
-- database rather than by remembering to check.
-- ---------------------------------------------------------------

create table if not exists tutors (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  institution  text,
  subjects     text[] not null default '{}',
  bio          text,
  reference_contact text,
  status       text not null default 'pending'
               check (status in ('pending','approved','paused','removed')),
  approved_at  timestamptz,
  created_at   timestamptz default now()
);

create table if not exists tutor_requests (
  id            serial primary key,
  student_id    uuid not null references auth.users(id) on delete cascade,
  syllabus_code text not null,
  topic_id      bigint references topics(id) on delete set null,
  note          text,
  tutor_id      uuid references tutors(user_id) on delete set null,
  status        text not null default 'open'
                check (status in ('open','matched','done','cancelled')),
  created_at    timestamptz default now()
);

alter table tutors         enable row level security;
alter table tutor_requests enable row level security;

create policy "approved tutors visible" on tutors
  for select using (status = 'approved');
create policy "own tutor row" on tutors
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own tutor requests" on tutor_requests
  for all using (auth.uid() = student_id or auth.uid() = tutor_id);
