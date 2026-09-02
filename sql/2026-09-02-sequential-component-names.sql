-- ===============================================================
-- MIGRATION 2026-09-02 — clear bogus "Paper 0 variant N" names
--
-- Run in the Supabase SQL editor. Standalone; depends on nothing.
--
-- Cambridge component codes 01-09 are standalone components (speaking
-- tests, coursework, orals, portfolios, research reports), NOT
-- <paper><variant>. The scraper wrote name = "Paper 0 variant N" and
-- paper_number = 0 for them, which is wrong — there is no Paper 0.
--
-- The client already suppresses the bad name at render time via
-- paperName() in src/lib/combinations.js, but the column is still
-- garbage at the source. This clears it so no future consumer
-- (or the timetable, once dated 01-09 exams exist) re-trips it.
-- ===============================================================


-- ---------------------------------------------------------------
-- 1. Dry run — how many rows, and which
-- ---------------------------------------------------------------

select count(*) as affected
from components
where component_code ~ '^0[0-9]$'
  and name ~ '^Paper 0 variant';
-- expected: 78

select syllabus_code, component_code, name, paper_number
from components
where component_code ~ '^0[0-9]$'
  and name ~ '^Paper 0 variant'
order by syllabus_code, component_code;
-- expected: 78 rows across 33 syllabuses, codes 01-05,
-- name 'Paper 0 variant 1'..'Paper 0 variant 5', paper_number 0


-- ---------------------------------------------------------------
-- 2. The fix
--
-- Sets name = null. Every place the client reads a component's name
-- was traced:
--   - combinations.js paperName(code, name): `name ?? ''`, and for a
--     0X code it returns '' WITHOUT reading name at all.
--   - componentDescription() -> paperName().  Used by SubjectPicker,
--     Boundaries and Predictor paper <select>s.
--   - Timetable.jsx (slot name + double-exam line) -> paperName(),
--     with a `|| code` fallback.
--   - ics.js (VEVENT SUMMARY + DESCRIPTION) -> paperName().
--   - getPapers() in queries.js selects name but has ZERO callers
--     (the Papers page was removed in acf4a17).
-- Every other `.name` in the client is a syllabus title or a topic
-- name, not a component. Nothing calls a method on a component name,
-- so there is no null-deref surface. React renders a null child as
-- nothing, never the text "null"/"undefined".
-- ---------------------------------------------------------------

update components
set name = null
where component_code ~ '^0[0-9]$'
  and name ~ '^Paper 0 variant';


-- ---------------------------------------------------------------
-- 3. Verify
-- ---------------------------------------------------------------

select count(*) as still_bad
from components
where component_code ~ '^0[0-9]$'
  and name ~ '^Paper 0 variant';
-- expected: 0


-- ---------------------------------------------------------------
-- NOT FIXED HERE — paper_number = 0 (tracked, separate task)
--
-- These same 78 rows have paper_number = 0, which is also wrong and
-- has no correct value (a sequential component isn't "paper N").
--
-- Blast radius (verified): NONE. getTopicsForComponent is called from
-- exactly one spot, Predictor.jsx:59, inside
--   if (component?.syllabus_code && component?.paper_number)
-- paper_number 0 is falsy, so the branch is skipped and topics is set
-- to [] with no query. Even if it did run, the live query
--   topic_components where syllabus_code = '8281' and paper_number = 0
-- returns [] / HTTP 200 — no throw. And topic_components has zero rows
-- for ALL 33 of these syllabuses at any paper_number, so their topic
-- panel is already empty for papers 1-6 too. paper_number = 0 changes
-- nothing observable that isn't already the case.
--
-- A real fix needs topic_components rows keyed by component_code (not
-- paper_number) for sequential components, or a nullable paper_number
-- plus a code-aware lookup. Left for later.
-- ---------------------------------------------------------------
