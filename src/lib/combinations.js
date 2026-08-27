/**
 * Cambridge component codes are <paper><variant>: 32 is Paper 3,
 * variant 2. The variant is set by your exam centre's region and
 * session — you do not pick it per paper. Every published A Level
 * combination therefore uses ONE consistent variant digit
 * (11,31,41,51 or 12,32,42,52 — never 11,32,42,52).
 *
 * A student who ticks a mixed set has built a timetable that has
 * never existed, and no syllabus threshold will ever match it.
 */

export function paperNumber(code) {
  return String(code).slice(0, -1)
}

export function variantOf(code) {
  return String(code).slice(-1)
}

/** Distinct variant digits across a set of component codes. */
export function variantsIn(codes) {
  return [...new Set(codes.map(variantOf))]
}

/** Paper numbers ticked more than once (e.g. both 11 and 12). */
export function duplicatePapers(codes) {
  const seen = {}
  for (const c of codes) {
    const p = paperNumber(c)
    seen[p] = (seen[p] ?? 0) + 1
  }
  return Object.entries(seen).filter(([, n]) => n > 1).map(([p]) => p)
}

/**
 * Problems worth telling the student about, in plain language.
 * Returns [] when the selection could correspond to a real timetable.
 */
export function checkSelection(codes) {
  const out = []
  if (codes.length === 0) return out

  const dupes = duplicatePapers(codes)
  if (dupes.length > 0) {
    out.push(
      `You've picked more than one variant of Paper ${dupes.join(' and ')}. ` +
      `You only sit one variant of each paper.`,
    )
  }

  const variants = variantsIn(codes)
  if (variants.length > 1) {
    out.push(
      `Mixed variants (${variants.join(', ')}). Your exam centre's region ` +
      `decides the variant, so every paper you sit has the same last digit.`,
    )
  }

  return out
}
