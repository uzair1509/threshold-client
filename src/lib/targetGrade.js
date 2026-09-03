// ===============================================================
// TARGET GRADE
//
// One subject, one target grade. Answers two questions off the
// student's already-logged timed marks and the published syllabus
// boundaries:
//
//   - every paper logged  -> how far the weighted total is from the
//     target's line (progress)
//   - papers still to sit -> the mark needed on each of them to reach
//     the target overall, or a plain "can't get there" (required /
//     unreachable)
//
// Boundaries move a lot between sessions, so "the line" is the mean of
// the target grade's threshold over the last few published sessions,
// with the full range carried alongside for the copy to be honest
// about it. Marks are split EVENLY across the papers not yet sat: the
// same percentage on each, which is the only split that never asks for
// more than 100% on one paper while the target is still reachable.
// ===============================================================

export const GRADE_ORDER = ['a*', 'a', 'b', 'c', 'd', 'e']

const SERIES_RANK = { 'F/M': 0, 'M/J': 1, 'O/N': 2 }

function byRecency(a, b) {
  if (a.year !== b.year) return b.year - a.year
  return (SERIES_RANK[b.series] ?? 0) - (SERIES_RANK[a.series] ?? 0)
}

/**
 * The line for one grade: mean of its threshold over the last `n`
 * published sessions, plus the full min/max across all of them.
 *
 * `sessions` is Overall's folded array:
 *   [{ series, year, grades: { 'a*': 214, a: 194, b: 161, ... } }]
 * Returns null when no session on record publishes this grade.
 */
export function gradeLine(sessions, grade, n = 3) {
  const withGrade = (sessions ?? [])
    .filter((s) => s.grades?.[grade] != null)
    .sort(byRecency)
  if (withGrade.length === 0) return null

  const all = withGrade.map((s) => s.grades[grade])
  const recent = all.slice(0, n)
  return {
    typical: Math.round(recent.reduce((a, b) => a + b, 0) / recent.length),
    min: Math.min(...all),
    max: Math.max(...all),
    sessions: all.length,
    recent: recent.length,
  }
}

/** How many sessions a given weighted total clears `grade` in. */
function clearsIn(sessions, grade, total) {
  return (sessions ?? []).filter(
    (s) => s.grades?.[grade] != null && total >= s.grades[grade],
  ).length
}

/**
 * papers: Overall's `papers` memo — each carries
 *   { component_code, name, attempts, mean, weighting,
 *     max_raw_mark, max_weighted_mark, weighted }
 * `weighted` is mean*weighting for a logged paper, null otherwise.
 *
 * Returns one of:
 *   { stage: 'none' }
 *   { stage: 'progress',    grade, line, total, gap, cleared, sessionsN }
 *   { stage: 'required',    grade, line, secured, need, pct, perPaper,
 *                           remaining, alreadyDone, cleared, sessionsN }
 *   { stage: 'unreachable', grade, line, secured, ceiling, short,
 *                           remaining, best }
 */
export function summariseTarget(papers, sessions, grade) {
  const line = gradeLine(sessions, grade)
  if (!line || !grade || (papers ?? []).length === 0) return { stage: 'none' }

  const logged = papers.filter((p) => p.attempts > 0)
  const remaining = papers.filter((p) => !(p.attempts > 0))
  const secured = logged.reduce((a, p) => a + (p.weighted ?? 0), 0)

  // ---- every paper logged: progress ----
  if (remaining.length === 0) {
    const total = Math.round(secured)
    return {
      stage: 'progress',
      grade,
      line,
      total,
      gap: total - line.typical,
      cleared: clearsIn(sessions, grade, total),
      sessionsN: sessions.length,
    }
  }

  const need = line.typical - secured
  const ceiling = remaining.reduce((a, p) => a + p.max_weighted_mark, 0)

  // ---- already have enough weighted marks in hand ----
  if (need <= 0) {
    return {
      stage: 'required',
      grade,
      line,
      secured: Math.round(secured),
      need: 0,
      pct: 0,
      alreadyDone: true,
      remaining,
      perPaper: remaining.map((p) => ({ ...p, needRaw: 0, needPct: 0 })),
      cleared: clearsIn(sessions, grade, line.typical),
      sessionsN: sessions.length,
    }
  }

  // ---- can't get there even at 100% on everything left ----
  if (need > ceiling) {
    return {
      stage: 'unreachable',
      grade,
      line,
      secured: Math.round(secured),
      ceiling: Math.round(secured + ceiling),
      short: Math.round(need - ceiling),
      remaining,
      best: bestReachable(sessions, grade, secured, ceiling, remaining),
    }
  }

  // ---- reachable: same percentage on every paper still to sit ----
  const pct = need / ceiling
  return {
    stage: 'required',
    grade,
    line,
    secured: Math.round(secured),
    need: Math.ceil(need),
    pct: Math.round(pct * 100),
    remaining,
    perPaper: remaining.map((p) => ({
      ...p,
      needRaw: Math.ceil(pct * p.max_raw_mark),
      needPct: Math.round(pct * 100),
    })),
    cleared: clearsIn(sessions, grade, line.typical),
    sessionsN: sessions.length,
  }
}

/** The best grade below `grade` still reachable at 100% on the rest. */
function bestReachable(sessions, grade, secured, ceiling, remaining) {
  for (let i = GRADE_ORDER.indexOf(grade) + 1; i < GRADE_ORDER.length; i++) {
    const g = GRADE_ORDER[i]
    const l = gradeLine(sessions, g)
    if (!l) continue
    const need = l.typical - secured
    if (need <= ceiling) {
      const pct = Math.max(0, need) / ceiling
      return {
        grade: g,
        typical: l.typical,
        need: Math.max(0, Math.ceil(need)),
        pct: Math.round(pct * 100),
        perPaper: remaining.map((p) => ({
          ...p,
          needRaw: Math.ceil(Math.max(0, pct) * p.max_raw_mark),
        })),
      }
    }
  }
  return null
}
