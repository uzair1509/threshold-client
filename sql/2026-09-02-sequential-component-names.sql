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
-- Sets name = null. The client reads it only through paperName(),
-- which returns '' for a sequential code before it looks at name,
-- so null is safe everywhere. (getPapers() in queries.js also
-- selects name but has no callers — the Papers page was removed.)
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
-- Where it currently bites: Predictor.jsx builds the "where your
-- marks went" topic breakdown with
--   getTopicsForComponent(syllabus_code, paper_number)
-- -> topic_components where paper_number = 0 -> always empty. It does
-- NOT crash: the effect guard `if (component?.paper_number)` treats 0
-- as falsy and sets topics = [] without querying. So for any 01-09
-- component the topic panel is silently, permanently empty.
--
-- A real fix needs topic_components rows keyed by component_code (not
-- paper_number) for sequential components, or a nullable paper_number
-- plus a code-aware lookup. Left for later.
-- ---------------------------------------------------------------
