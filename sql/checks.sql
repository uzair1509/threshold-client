-- ===============================================================
-- Threshold — read-only database checks.
-- Paste into the Supabase SQL editor and run. Every statement is a
-- SELECT against the catalogs or your tables; nothing here writes.
-- The editor shows only the LAST result of a multi-statement run, so
-- run each numbered block on its own (select it, then Run selected).
-- ===============================================================


-- ---------------------------------------------------------------
-- 1a. Is user_components.component_id a foreign key, and what does
--     deleting a component do to it?
--
-- LOOK FOR: one row, referenced_table = components,
--           on_delete = 'CASCADE'.
--   - zero rows            -> no foreign key at all; orphans are possible.
--   - on_delete NO ACTION / RESTRICT -> deleting a component fails, or
--     (if it is deferred) leaves dangling rows. getMyComponents()
--     filters null embeds defensively either way.
-- ---------------------------------------------------------------
select
  con.conname                                   as constraint_name,
  con.conrelid::regclass                        as on_table,
  a.attname                                     as column_name,
  con.confrelid::regclass                       as referenced_table,
  case con.confdeltype
    when 'a' then 'NO ACTION'
    when 'r' then 'RESTRICT'
    when 'c' then 'CASCADE'
    when 'n' then 'SET NULL'
    when 'd' then 'SET DEFAULT'
  end                                           as on_delete,
  con.condeferrable                             as deferrable
from pg_constraint con
join pg_attribute a
  on a.attrelid = con.conrelid and a.attnum = any (con.conkey)
where con.contype = 'f'
  and con.conrelid = 'public.user_components'::regclass
  and a.attname = 'component_id';


-- 1b. Orphans: user_components rows whose component no longer exists.
--
-- LOOK FOR: zero rows. Any row here is a student's pick that points at
-- nothing; if 1a showed CASCADE this should be impossible, so rows
-- mean the constraint is missing or was added NOT VALID.
select uc.user_id, uc.component_id
from public.user_components uc
left join public.components c on c.id = uc.component_id
where c.id is null;


-- ---------------------------------------------------------------
-- 2a. Is there a trigger that creates a profiles row on signup?
--
-- LOOK FOR: a row on auth.users, AFTER INSERT, whose function body
-- inserts into public.profiles (handle_new_user was named in the
-- 2026-09-04 audit migration). No row = nobody gets a profiles row
-- automatically, which is why setMyZone() inserts one when missing.
-- ---------------------------------------------------------------
select
  t.tgname                                      as trigger_name,
  t.tgenabled                                   as enabled,   -- 'O' = enabled
  pg_get_triggerdef(t.oid)                      as definition,
  p.proname                                     as function_name,
  p.prosecdef                                   as security_definer,
  position('profiles' in pg_get_functiondef(p.oid)) > 0
                                                as function_mentions_profiles
from pg_trigger t
join pg_proc p on p.oid = t.tgfoid
where t.tgrelid = 'auth.users'::regclass
  and not t.tgisinternal;


-- 2b. Auth users with no profiles row.
--
-- LOOK FOR: zero rows ideally. Rows = accounts created before the
-- trigger existed, or while it was broken. They are harmless for
-- getMyZone() (maybeSingle -> no zone) but they are exactly the
-- students for whom setMyZone() has to insert.
select u.id, u.email, u.created_at
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null
order by u.created_at;


-- ---------------------------------------------------------------
-- 3. my_component_summary — its definition (audit C6).
--
-- LOOK FOR, in the SQL text of `definition`:
--   - does the aggregate behind mean_mark have "where timed" /
--     "timed = true" / "filter (where timed)"?
--       yes -> mean_mark is exam-condition only; fine.
--       no  -> mean_mark blends untimed practice in. The client already
--              avoids it (Predictor and Overall average timed attempts
--              themselves), but anything else reading the view is wrong.
--   - security_invoker: should be on (see reloptions), otherwise the view
--     runs as its owner and can leak other students' marks.
-- ---------------------------------------------------------------
select
  pg_get_viewdef('public.my_component_summary'::regclass, true) as definition,
  c.reloptions                                                  as view_options
from pg_class c
where c.oid = 'public.my_component_summary'::regclass;


-- ---------------------------------------------------------------
-- 4. exam_dates.sitting values other than am / pm / ev.
--
-- LOOK FOR: zero rows. Anything listed is a value the client has no
-- label or start time for (it falls back to the raw text and a 09:00
-- calendar start), and NULL would have crashed the day sort before
-- this pass. 'count' says how many dates carry it.
-- ---------------------------------------------------------------
select sitting, count(*) as dates
from public.exam_dates
where sitting is null
   or sitting not in ('am', 'pm', 'ev')
group by sitting
order by dates desc;


-- ---------------------------------------------------------------
-- 5. syllabus_thresholds rows with a null `components` value.
--
-- LOOK FOR: zero rows. getSyllabusCombinations() skips them, and
-- syllabus_forecast matches on the component list, so such a row can
-- never be found from the Overall page. Rows here are scraper output
-- that lost its component list; the scraper should be fixed and the
-- rows reloaded, not patched by hand.
-- ---------------------------------------------------------------
select st.*
from public.syllabus_thresholds st
where st.components is null
order by st.syllabus_code, st.session_id, st.grade;
