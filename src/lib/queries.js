import { sb } from './supabase'
import { readGuestPicks, clearGuestPicks } from './guestPicks'
import { readTargets, clearTargets } from './targets'

// ===============================================================
// AUTH-ERROR RETRY
// A transient clock skew between our stored session and the Supabase
// edge can make PostgREST reject an otherwise-valid JWT ("JWT expired"
// / PGRST301, or a JWSError with the token's iat in the future). That
// dead-ends a gated screen — onboarding especially — on an error that
// heals itself. Refresh the session once and retry before surfacing it.
// ===============================================================

function isAuthError(error) {
  if (!error) return false
  const code = String(error.code ?? '')
  const msg = String(error.message ?? '').toLowerCase()
  return (
    code === 'PGRST301' ||
    error.status === 401 ||
    msg.includes('jwt') ||
    msg.includes('token is expired') ||
    msg.includes('issued at future')
  )
}

/**
 * Run a Supabase read and, on a JWT/auth error, refresh the session
 * and try once more. `build` must return a FRESH query each call — a
 * query builder can only be awaited once.
 */
async function withAuthRetry(build) {
  const first = await build()
  if (!isAuthError(first.error)) return first
  await sb.auth.refreshSession()
  return build()
}

// ===============================================================
// REFERENCE DATA — readable without a session
// ===============================================================

/**
 * Only syllabuses that actually have components seeded.
 * The reference table holds 38 codes but the scraper has loaded
 * five, so listing all 38 sends most visitors to an empty paper
 * list on their first click.
 */
export async function getSyllabuses() {
  const { data, error } = await withAuthRetry(() =>
    sb.from('components').select('syllabuses!inner ( code, title, level )'),
  )
  if (error) throw error

  const seen = new Map()
  for (const r of data) {
    const s = r.syllabuses
    if (s && !seen.has(s.code)) seen.set(s.code, s)
  }
  return [...seen.values()].sort((a, b) => a.code.localeCompare(b.code))
}

export async function getComponents(syllabusCode) {
  const { data, error } = await withAuthRetry(() =>
    sb
      .from('components')
      .select('id, component_code, paper_number, variant, name, max_raw_mark, max_weighted_mark')
      .eq('syllabus_code', syllabusCode)
      .order('paper_number')
      .order('variant'),
  )
  if (error) throw error
  return data
}

export async function getSessions() {
  const { data, error } = await withAuthRetry(() =>
    sb
      .from('exam_sessions')
      .select('id, series, year')
      .order('year', { ascending: false })
      .order('series'),
  )
  if (error) throw error
  return data
}

/** Full boundary history for one component — powers the scale graphic. */
export async function getBoundaryHistory(componentId) {
  const { data, error } = await sb
    .from('component_thresholds')
    .select('grade, raw_mark, exam_sessions!inner ( id, series, year )')
    .eq('component_id', componentId)
    .order('year', { foreignTable: 'exam_sessions', ascending: false })
  if (error) throw error

  const bySession = new Map()
  for (const r of data) {
    const s = r.exam_sessions
    if (!bySession.has(s.id)) {
      bySession.set(s.id, { sessionId: s.id, series: s.series, year: s.year, grades: {} })
    }
    bySession.get(s.id).grades[r.grade] = r.raw_mark
  }
  return [...bySession.values()]
}

// ===============================================================
// USER DATA — requires a session; RLS scopes every row to auth.uid()
// ===============================================================

/** Replace the user's whole subject selection in one go. */
export async function setMyComponents(userId, componentIds) {
  const del = await sb.from('user_components').delete().eq('user_id', userId)
  if (del.error) throw del.error

  if (componentIds.length === 0) return []

  const { data, error } = await sb
    .from('user_components')
    .insert(componentIds.map((id) => ({ user_id: userId, component_id: id })))
    .select()
  if (error) throw error
  return data
}

/**
 * Carry a logged-out visitor's onboarding picks into their account on
 * first sign-in. Only applies them if the account has NO subjects yet —
 * an established selection is never overwritten by a stray guest cart.
 * Clears the local picks either way. Safe to call on every auth change.
 *
 * Both Auth.jsx (right after sign-in) and App.jsx (on the SIGNED_IN
 * event) call this, so it can fire twice near-simultaneously; the
 * in-flight guard collapses that to one run — without it two concurrent
 * setMyComponents() calls could interleave their delete/insert.
 */
let reconciling = null
export function reconcileGuestPicks(userId) {
  if (!userId) return Promise.resolve()
  if (reconciling) return reconciling
  reconciling = (async () => {
    const pending = readGuestPicks()
    if (pending.length === 0) return

    const existing = await withAuthRetry(() =>
      sb.from('user_components').select('component_id'),
    )
    if (existing.error) throw existing.error

    if ((existing.data ?? []).length === 0) {
      await setMyComponents(userId, pending)
    }
    clearGuestPicks()
  })().finally(() => { reconciling = null })
  return reconciling
}

// ---------------------------------------------------------------
// TARGET GRADE — one row per (user, syllabus), see user_targets
// ---------------------------------------------------------------

/** { [syllabusCode]: grade } for the signed-in user. */
export async function getMyTargets() {
  const { data, error } = await withAuthRetry(() =>
    sb.from('user_targets').select('syllabus_code, target_grade'),
  )
  if (error) throw error
  const out = {}
  for (const r of data ?? []) out[r.syllabus_code] = r.target_grade
  return out
}

/** Set the target for one subject, or clear it with a falsy grade. */
export async function setMyTarget(userId, syllabusCode, grade) {
  if (!grade) {
    const { error } = await sb
      .from('user_targets')
      .delete()
      .eq('user_id', userId)
      .eq('syllabus_code', syllabusCode)
    if (error) throw error
    return
  }
  const { error } = await sb.from('user_targets').upsert(
    { user_id: userId, syllabus_code: syllabusCode, target_grade: grade, updated_at: new Date().toISOString() },
    { onConflict: 'user_id,syllabus_code' },
  )
  if (error) throw error
}

/**
 * Carry any targets a visitor set before signing in into the account.
 * Per subject, and only where the account has no target yet — an
 * existing one is never overwritten. Clears the local copy either way.
 */
let reconcilingTargets = null
export function reconcileGuestTargets(userId) {
  if (!userId) return Promise.resolve()
  if (reconcilingTargets) return reconcilingTargets
  reconcilingTargets = (async () => {
    const local = readTargets()
    const codes = Object.keys(local)
    if (codes.length === 0) return

    const existing = await getMyTargets().catch(() => ({}))
    for (const code of codes) {
      if (!existing[code]) await setMyTarget(userId, code, local[code])
    }
    clearTargets()
  })().finally(() => { reconcilingTargets = null })
  return reconcilingTargets
}

export async function getMyComponents() {
  const { data, error } = await withAuthRetry(() =>
    sb
      .from('user_components')
      .select('components ( id, syllabus_code, component_code, name, max_raw_mark, max_weighted_mark, paper_number, variant )'),
  )
  if (error) throw error
  // The component_id FK is ON DELETE CASCADE, so a row should never
  // outlive its component — but a null embed here would crash every
  // consumer that maps over the result, so drop them defensively.
  // (Same guard as getTopicsForComponent.)
  return (data ?? []).map((r) => r.components).filter(Boolean)
}

/**
 * Log a past-paper attempt, plus where the marks went.
 * topicLosses: [{ topicId, marksLost }]
 */
export async function logAttempt({ userId, componentId, sessionId, rawMark, timed = true, takenAt, topicLosses = [] }) {
  const { data: attempt, error } = await sb
    .from('attempts')
    .insert({
      user_id: userId,
      component_id: componentId,
      session_id: sessionId,
      raw_mark: rawMark,
      timed,
      ...(takenAt ? { taken_at: takenAt } : {}),
    })
    .select()
    .single()
  if (error) throw error

  if (topicLosses.length > 0) {
    const { error: lossErr } = await sb.from('attempt_topic_losses').insert(
      topicLosses.map((t) => ({
        attempt_id: attempt.id,
        topic_id: t.topicId,
        marks_lost: t.marksLost,
      }))
    )
    // The attempt itself is saved; surface the partial failure rather than
    // silently dropping the topic breakdown.
    if (lossErr) throw new Error(`Attempt saved, topic breakdown failed: ${lossErr.message}`)
  }

  return attempt
}

export async function getMyAttempts(componentId) {
  const { data, error } = await withAuthRetry(() => {
    let q = sb
      .from('attempts')
      .select('id, component_id, session_id, raw_mark, timed, taken_at, exam_sessions ( series, year )')
      .order('taken_at', { ascending: false })
    if (componentId) q = q.eq('component_id', componentId)
    return q
  })
  if (error) throw error
  return data
}

export async function deleteAttempt(attemptId) {
  const { error } = await sb.from('attempts').delete().eq('id', attemptId)
  if (error) throw error
}

// ===============================================================
// THE PREDICTOR RPC
// Calls grade_for_mark(p_component_id, p_raw_mark) in Postgres.
// Returns one row per past session with the grade that mark would
// have earned and the marks to the next grade up.
// ===============================================================

export async function gradeForMark(componentId, rawMark) {
  const { data, error } = await sb.rpc('grade_for_mark', {
    p_component_id: componentId,
    p_raw_mark: rawMark,
  })
  if (error) throw error
  return data // [{ session_id, series, year, grade, margin }]
}// ===============================================================
// APPEND TO THE END OF src/lib/queries.js
// A* lives on the weighted syllabus total, never on one paper.
// ===============================================================

/**
 * Every past session's syllabus-level thresholds for one combination
 * of papers, with the margin against a given weighted total.
 *
 * componentCodes: ['11','31','41','51'] — must be exactly the papers
 * the student sits. Carry-forward rows are excluded server-side.
 *
 * -> [{ session_id, series, year, components, max_weighted_mark,
 *       grade, threshold, margin }]
 */
export async function syllabusForecast(syllabusCode, componentCodes, weightedMark) {
  const { data, error } = await sb.rpc('syllabus_forecast', {
    p_syllabus_code: syllabusCode,
    p_component_codes: componentCodes,
    p_weighted_mark: weightedMark,
  })
  if (error) throw error
  return data
}

/**
 * Every A Level paper combination Cambridge has published thresholds
 * for. Rows with an empty component list are skipped; everything else
 * is offered as-is.
 *
 * No "one zonal variant throughout" filter — that assumption is false.
 * Over half the published A-level combinations mix variants across
 * papers (9700 '11, 21, 32, 41, 51', 9709 '31, 41, 87', …), and a
 * filter keyed on the last digit silently hid all of them.
 */
export async function getSyllabusCombinations(syllabusCode) {
  const { data, error } = await sb
    .from('syllabus_thresholds')
    .select('components')
    .eq('syllabus_code', syllabusCode)
    .eq('level', 'A')
  if (error) throw error

  const seen = new Set()
  for (const r of data ?? []) {
    const codes = (r.components ?? '').replace(/\s/g, '').split(',').filter(Boolean)
    if (codes.length === 0) continue
    seen.add(r.components)
  }
  return [...seen].sort()
}

/**
 * Topics examined by ONE paper, not the whole syllabus.
 *
 * 9709 Paper 1 covers section 1 only; 3.6 Vectors is Pure 3 content
 * and can't lose you marks on P1. Showing the full syllabus list on
 * every paper made the breakdown wrong.
 */
export async function getTopicsForComponent(syllabusCode, paperNumber) {
  const { data, error } = await sb
    .from('topic_components')
    .select('topics ( id, name, syllabus_ref )')
    .eq('syllabus_code', syllabusCode)
    .eq('paper_number', paperNumber)
  if (error) throw error

  return (data ?? [])
    .map((r) => r.topics)
    .filter(Boolean)
    .sort((a, b) => a.syllabus_ref.localeCompare(b.syllabus_ref, undefined, { numeric: true }))
}

// ===============================================================
// TIMETABLE
// One timetable per (session, zone) — Zone 4 sits a paper on a
// different day from Zone 1, so the zone is never optional.
// ===============================================================

/** Every (series, year, zone) Threshold has dates for. */
export async function getTimetables() {
  const { data, error } = await withAuthRetry(() =>
    sb.from('timetables').select('id, zone, exam_sessions!inner ( id, series, year )'),
  )
  if (error) throw error

  return (data ?? []).map((r) => ({
    id: r.id,
    zone: r.zone,
    sessionId: r.exam_sessions.id,
    series: r.exam_sessions.series,
    year: r.exam_sessions.year,
  }))
}

/** Dated exams for one timetable, oldest first. */
export async function getExamDates(timetableId) {
  const { data, error } = await withAuthRetry(() =>
    sb
      .from('exam_dates')
      .select(`
        exam_date, sitting, duration_min,
        components!inner ( id, syllabus_code, component_code, name, paper_number )
      `)
      .eq('timetable_id', timetableId)
      .order('exam_date'),
  )
  if (error) throw error

  return (data ?? []).map((r) => ({
    componentId: r.components.id,
    syllabusCode: r.components.syllabus_code,
    componentCode: r.components.component_code,
    name: r.components.name,
    paperNumber: r.components.paper_number,
    date: r.exam_date,
    sitting: r.sitting,
    durationMin: r.duration_min,
  }))
}

/**
 * The student's zone, if they've told us. maybeSingle(), not single():
 * a student who hasn't set a zone yet may have no profiles row, and
 * that's "no zone", not an error that should dead-end the Timetable.
 */
export async function getMyZone() {
  const { data, error } = await withAuthRetry(() =>
    sb.from('profiles').select('zone').maybeSingle(),
  )
  if (error) throw error
  return data?.zone ?? null
}

export async function setMyZone(zone) {
  const { data: u } = await sb.auth.getUser()
  if (!u?.user?.id) throw new Error('You need to be signed in to set a zone.')
  const { error } = await sb.from('profiles').update({ zone }).eq('id', u.user.id)
  if (error) throw error
}


