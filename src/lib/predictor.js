import { gradeForMark, getMySummary, getMyTopicLosses, getMyAttempts } from './queries'

// ===============================================================
// PREDICTOR
//
// Cambridge publishes COMPONENT thresholds for grades a-e only.
// A* is awarded on the WEIGHTED SYLLABUS TOTAL, not per paper.
// Nothing in this file claims an A* line on a single component —
// that belongs in the syllabus-level view, off syllabus_thresholds.
// ===============================================================

const HALF_LIFE = 4        // attempts
const MIN_N = 4            // below this, no distribution claims
const RECENT_YEARS = 5

/**
 * Marks-to-next-grade, averaged across sessions.
 * Boundaries move between sessions, so a single number is a lie —
 * report the spread too.
 */
export function marginStats(rows) {
  const margins = rows.map((r) => r.margin).filter((m) => m > 0)
  if (margins.length === 0) return { mean: 0, min: 0, max: 0, n: 0 }

  const mean = margins.reduce((a, b) => a + b, 0) / margins.length
  return {
    mean: Math.round(mean * 10) / 10,
    min: Math.min(...margins),
    max: Math.max(...margins),
    n: margins.length,
  }
}

/**
 * How often a given mark would have earned each grade.
 * Returns e.g. { a: 7, b: 1 } across 8 sessions.
 */
export function gradeFrequency(rows) {
  const counts = {}
  for (const r of rows) counts[r.grade] = (counts[r.grade] ?? 0) + 1
  return counts
}

/**
 * The number to treat as "your mark" for a component: the recency-
 * weighted mean of your TIMED attempts. Untimed attempts are excluded
 * entirely, matching summarisePrediction — never average them in the
 * way my_component_summary.mean_mark does. null when nothing is timed.
 *
 * This is the same value summarisePrediction() reports as `mean`, so a
 * grade looked up from it lines up with the average shown to the user.
 */
export function timedMean(attempts) {
  const timed = [...(attempts ?? [])]
    .filter((a) => a.timed && Number.isFinite(a.raw_mark))
    .sort((a, b) => new Date(a.taken_at) - new Date(b.taken_at))
  if (timed.length === 0) return null
  return weightedMean(timed.map((a) => a.raw_mark), recencyWeights(timed.length))
}

// ---------------------------------------------------------------
// Internals
// ---------------------------------------------------------------

/** Exponential weight by position: newest attempt gets 1, decaying backwards. */
function recencyWeights(n) {
  const lambda = Math.log(2) / HALF_LIFE
  return Array.from({ length: n }, (_, i) => Math.exp(-lambda * (n - 1 - i)))
}

function weightedMean(values, weights) {
  const wSum = weights.reduce((a, b) => a + b, 0)
  if (wSum === 0) return 0
  return values.reduce((acc, v, i) => acc + v * weights[i], 0) / wSum
}

/** Reliability-weighted sample sd (Kish effective-n correction). */
function weightedSd(values, weights, mean) {
  const wSum = weights.reduce((a, b) => a + b, 0)
  const wSqSum = weights.reduce((a, b) => a + b * b, 0)
  const effN = (wSum * wSum) / wSqSum
  if (effN <= 1) return null

  const denom = wSum * (1 - wSqSum / (wSum * wSum))
  if (denom <= 0) return null

  const variance =
    values.reduce((acc, v, i) => acc + weights[i] * (v - mean) ** 2, 0) / denom

  return Math.sqrt(Math.max(variance, 0))
}

/** Mean of the newer half minus mean of the older half, in marks. */
function trendMarks(values) {
  const mid = Math.floor(values.length / 2)
  if (mid === 0) return 0
  const older = values.slice(0, mid)
  const newer = values.slice(values.length - mid)
  const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length
  return avg(newer) - avg(older)
}

function sessionYear(row) {
  return row.year ?? row.session_year ?? row.session?.year ?? null
}

/**
 * sd thresholds scale with paper size — 8 marks means something very
 * different on a 40-mark paper than on a 75-mark one.
 */
function confidenceFor(n, sd, maxRawMark) {
  const scale = (maxRawMark ?? 75) / 75
  const loose = 8 * scale
  const bad = 12 * scale

  if (sd == null) return 'moderate'
  if (sd > bad) return 'low'
  if (sd > loose || n < 6) return 'moderate'
  return 'high'
}

// ---------------------------------------------------------------
// Forecast
// ---------------------------------------------------------------

/**
 * Turn a set of attempts into an honest forecast for one component.
 *
 * Decisions made here, which the UI should state plainly:
 *  1. Untimed attempts are EXCLUDED, not down-weighted. They inflate
 *     the mean and there is no principled weight for them. The count
 *     is returned so the UI can say what was left out.
 *  2. Recent attempts count more — exponential, half-life 4 attempts.
 *  3. Below 4 timed attempts: mean only. sd, trend and grade shares
 *     are suppressed rather than shown as small confident numbers.
 *  4. Boundary drift is surfaced, not smoothed — the last 5 years are
 *     reported separately alongside the all-time figures.
 *
 * gradeShareA is a HISTORICAL FREQUENCY, not a probability. It is the
 * share of past sessions in which this mean mark would have reached
 * grade a. Label it that way. It says nothing about your own variance.
 */
export function summarisePrediction(attempts, boundaries, opts = {}) {
  const rows = boundaries ?? []

  const all = [...(attempts ?? [])]
    .filter((a) => Number.isFinite(a.raw_mark))
    .sort((a, b) => new Date(a.taken_at) - new Date(b.taken_at))

  const timed = all.filter((a) => a.timed)
  const excludedUntimed = all.length - timed.length
  const n = timed.length

  const base = {
    n,
    excludedUntimed,
    stage: 'empty',
    mean: null,
    sd: null,
    trend: null,
    modalGrade: null,
    gradeShareA: null,
    marksToNext: marginStats(rows),
    recent: null,
    confidence: 'insufficient',
    note: null,
    weighting: null,
  }

  if (n === 0) {
    return {
      ...base,
      note:
        excludedUntimed > 0
          ? 'All attempts were untimed. Sit one under timed conditions for a forecast.'
          : 'No attempts yet.',
    }
  }

  const values = timed.map((a) => a.raw_mark)
  const weights = recencyWeights(n)
  const mean = weightedMean(values, weights)

  if (n < MIN_N) {
    // Below 4 attempts we can't speak to spread or trend — but we can say
    // what this mark earned in each past session. That's real and it's
    // available now. Hold back only the distribution language.
    const freq = gradeFrequency(rows)
    const modalGrade =
      Object.entries(freq).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
    const markLabel = opts.maxRawMark
      ? `${Math.round(mean)}/${opts.maxRawMark}`
      : `${Math.round(mean)}`

    return {
      ...base,
      stage: 'provisional',
      mean: Math.round(mean * 10) / 10,
      modalGrade,
      gradeShareA:
        rows.length > 0
          ? rows.filter((r) => r.grade === 'a').length / rows.length
          : null,
      note:
        n === 1
          ? `One timed attempt so far (${markLabel}). Here's what that mark would have earned in each past session.`
          : `${n} timed attempts so far, averaging ${markLabel}. Here's what that average would have earned in each past session.`,
    }
  }

  const sd = weightedSd(values, weights, mean)
  const trend = trendMarks(values)

  const freq = gradeFrequency(rows)
  const modalGrade =
    Object.entries(freq).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null

  const gradeShareA =
    rows.length > 0 ? rows.filter((r) => r.grade === 'a').length / rows.length : null

  const years = rows.map(sessionYear).filter((y) => y != null)
  const cutoff = years.length ? Math.max(...years) - (RECENT_YEARS - 1) : null
  const recentRows =
    cutoff == null ? [] : rows.filter((r) => (sessionYear(r) ?? -Infinity) >= cutoff)

  const recent =
    recentRows.length > 0
      ? {
          n: recentRows.length,
          sinceYear: cutoff,
          frequency: gradeFrequency(recentRows),
          marksToNext: marginStats(recentRows),
        }
      : null

  return {
    n,
    excludedUntimed,
    mean: Math.round(mean * 10) / 10,
    sd: sd == null ? null : Math.round(sd * 10) / 10,
    trend: Math.round(trend * 10) / 10,
    modalGrade,
    gradeShareA,
    marksToNext: marginStats(rows),
    recent,
    stage: 'full',
    confidence: confidenceFor(n, sd, opts.maxRawMark),
    note: null,
    weighting: `Timed attempts only; recent attempts weighted more (half-life ${HALF_LIFE}).`,
  }
}

// ---------------------------------------------------------------
// Convenience wrapper
// ---------------------------------------------------------------

export async function buildPredictorCard(componentId) {
  const summary = await getMySummary(componentId)
  if (!summary || summary.attempts === 0) {
    return { state: 'empty' }
  }

  const rows = await gradeForMark(componentId, Math.round(summary.mean_mark))
  const losses = await getMyTopicLosses(componentId)
  const attempts = await getMyAttempts(componentId)

  return {
    state: 'ready',
    summary,
    boundaries: rows,
    margins: marginStats(rows),
    frequency: gradeFrequency(rows),
    topicLosses: losses,
    forecast: summarisePrediction(attempts, rows, {
      maxRawMark: summary.max_raw_mark,
    }),
  }
}
