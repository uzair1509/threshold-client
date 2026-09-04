-- ===============================================================
-- MIGRATION 2026-09-04 — security audit fixes
--
-- Run in the Supabase SQL editor (already applied directly to
-- production via `supabase db query --linked` during the audit;
-- this file is the record of what ran, in order).
-- ===============================================================

-- ---------------------------------------------------------------
-- 1. CRITICAL — my_component_summary leaked every user's mark data.
--
-- The view was owned by `postgres` (BYPASSRLS) with no
-- security_invoker option, so it ran under the owner's permissions
-- instead of the querying user's — silently bypassing attempts'
-- "own attempts" RLS policy for anyone with the anon key. Setting
-- security_invoker=on makes it respect the caller's own RLS, exactly
-- like its sibling view my_topic_losses already did.
-- ---------------------------------------------------------------

alter view public.my_component_summary set (security_invoker = on);


-- ---------------------------------------------------------------
-- 5. handle_new_user / rls_auto_enable are SECURITY DEFINER
--    internal-only functions (an auth.users trigger and a DDL event
--    trigger respectively) with no legitimate reason to be callable
--    directly. Postgres already refuses direct invocation of
--    trigger/event_trigger-return-type functions outside their real
--    firing context, so this was not exploitable — but the advisor
--    flags both EXECUTE grants (anon AND authenticated) as
--    unnecessary privilege, so both are revoked here rather than
--    just authenticated, to actually clear the flags.
-- ---------------------------------------------------------------

revoke execute on function public.handle_new_user() from anon, authenticated;
revoke execute on function public.rls_auto_enable() from anon, authenticated;

-- Postgres grants EXECUTE to PUBLIC by default on CREATE FUNCTION, and
-- every role (including anon/authenticated) inherits PUBLIC's grants —
-- the two revokes above don't touch it. Confirmed via information_schema
-- .routine_privileges that both functions still carried an explicit
-- PUBLIC row after the first revoke, which is what the advisor was
-- (correctly) still flagging. Must be revoked separately.
revoke execute on function public.handle_new_user() from public;
revoke execute on function public.rls_auto_enable() from public;


-- ---------------------------------------------------------------
-- 6. delete_my_account is correctly guarded (checks auth.uid() is
--    null, scopes every delete to that uid) but has no reason to be
--    callable by anon — only a signed-in user can meaningfully use
--    it. Keep authenticated's grant; drop anon's.
-- ---------------------------------------------------------------

revoke execute on function public.delete_my_account() from anon;


-- ---------------------------------------------------------------
-- 7. grade_for_mark / syllabus_forecast: pin search_path. Both are
--    SECURITY INVOKER (not elevated), so this is hygiene rather than
--    a privilege-escalation fix — logic is unchanged, byte-for-byte,
--    from the live definitions; only the SET clause is added.
-- ---------------------------------------------------------------

create or replace function public.grade_for_mark(p_component_id bigint, p_raw_mark smallint)
returns table(session_id bigint, series text, year smallint, grade text, margin smallint)
language sql
stable
set search_path = public, pg_temp
as $$
  select
    s.id,
    s.series,
    s.year,
    coalesce(
      (select ct.grade from component_thresholds ct
        where ct.component_id = p_component_id
          and ct.session_id = s.id
          and ct.raw_mark <= p_raw_mark
        order by ct.raw_mark desc limit 1),
      'u'
    ) as grade,
    -- marks to the next grade up (negative = already above the top band)
    coalesce(
      (select ct.raw_mark - p_raw_mark from component_thresholds ct
        where ct.component_id = p_component_id
          and ct.session_id = s.id
          and ct.raw_mark > p_raw_mark
        order by ct.raw_mark asc limit 1),
      0
    )::smallint as margin
  from exam_sessions s
  where exists (
    select 1 from component_thresholds ct
    where ct.component_id = p_component_id and ct.session_id = s.id
  )
  order by s.year desc, s.series;
$$;

create or replace function public.syllabus_forecast(p_syllabus_code text, p_component_codes text[], p_weighted_mark integer)
returns table(session_id bigint, series text, year integer, components text, max_weighted_mark integer, grade text, threshold integer, margin integer)
language sql
stable
set search_path = public, pg_temp
as $$
  with combos as (
    select st.session_id, st.components, st.max_weighted_mark,
           string_to_array(replace(st.components, ' ', ''), ',') as codes
    from syllabus_thresholds st
    where st.syllabus_code = p_syllabus_code
      and st.level = 'A'
    group by st.session_id, st.components, st.max_weighted_mark
  ),
  matched as (
    -- only combinations made entirely of papers the student sits
    select c.* from combos c
    where c.codes <@ p_component_codes
      and array_length(c.codes, 1) = array_length(p_component_codes, 1)
  )
  select m.session_id,
         es.series,
         es.year,
         m.components,
         m.max_weighted_mark,
         st.grade,
         st.weighted_mark,
         st.weighted_mark - p_weighted_mark as margin
  from matched m
  join exam_sessions es on es.id = m.session_id
  join syllabus_thresholds st
    on st.session_id = m.session_id
   and st.components = m.components
   and st.syllabus_code = p_syllabus_code
  order by es.year desc, es.series, st.grade;
$$;


-- ---------------------------------------------------------------
-- 8. TRUNCATE is the one operation RLS cannot restrict in Postgres.
--    Neither anon nor authenticated has any legitimate use for it —
--    revoke as defense-in-depth against a future raw-SQL RPC or a
--    leaked DB connection string.
-- ---------------------------------------------------------------

revoke truncate on all tables in schema public from anon, authenticated;


-- ---------------------------------------------------------------
-- 9. paper_links had two functionally-identical SELECT policies
--    ("paper_links readable by all" and "read links"). Keep the
--    former (matches this table's own naming, and the convention
--    used by exam_dates/timetables/topic_components); drop the
--    latter.
-- ---------------------------------------------------------------

drop policy if exists "read links" on public.paper_links;
