/**
 * Cambridge component codes are two digits, and there are two schemes.
 *
 *   <paper><variant>  — first digit 1-9 is the paper number, second is
 *   the zonal variant (11,31,41,51 or 12,32,42,52). A candidate sits
 *   ONE variant of each paper; a mixed set (11,32,42,52) is a timetable
 *   that never existed and no threshold will match it. Second digit 0
 *   (50, 60) is a paper with no zonal variant.
 *
 *   sequential  — first digit 0 (01-09). There is no "Paper 0": the
 *   whole code is a standalone component — a speaking test, oral,
 *   portfolio, coursework or research report. Cambridge produces no
 *   zonal variants of these, and 02/03/04 within one syllabus are
 *   DIFFERENT components (different max marks), not interchangeable
 *   variants of one paper.
 *
 * The scheme is read off the code itself, not a syllabus allowlist, so
 * a language or arts syllabus loaded in a later scrape is classified
 * correctly with no code change here.
 */

/** True for 01-09: a standalone component, not <paper><variant>. */
export function isSequentialComponent(code) {
  return /^0[0-9]$/.test(String(code))
}

/**
 * A key that is equal for two codes exactly when a candidate could only
 * sit one of them. Variants of the same paper share it (11 and 12 ->
 * "1"); distinct sequential components do not (02 -> "02", 03 -> "03").
 */
export function paperNumber(code) {
  const s = String(code)
  return isSequentialComponent(s) ? s : s.slice(0, -1)
}

/** The zonal variant digit, or null when the code doesn't carry one. */
export function variantOf(code) {
  const s = String(code)
  if (isSequentialComponent(s)) return null
  const v = s.slice(-1)
  return v === '0' ? null : v
}

/** Distinct zonal variants across a set of codes (sequential ones ignored). */
export function variantsIn(codes) {
  return [...new Set(codes.map(variantOf).filter((v) => v != null))]
}

/**
 * The scraper stores `name` as "Paper <n> variant <m>", which is right
 * for <paper><variant> codes but nonsense ("Paper 0 variant 2") for a
 * sequential component — there the code itself ("Paper 02") is the whole
 * label, so the name is dropped.
 *
 * Every place that shows a component's name — the pickers, the boundary
 * browser, the timetable, the calendar export — must go through this,
 * not `component.name` directly.
 */
export function paperName(code, name) {
  return isSequentialComponent(code) ? '' : (name ?? '')
}

/** Same, taking a component row. */
export function componentDescription(component) {
  return paperName(component?.component_code, component?.name)
}

/**
 * The one human-readable label for a component, parsed from its CODE
 * alone — never the scraper's `name` column, which is unreliable
 * ("Paper 5 variant 8", empty, …). Every component row renders exactly
 * this, at one weight, so nothing reads as two numbers for one paper.
 *
 *   01–09  → "Paper 1"             standalone component; the code IS the name
 *   50, 60 → "Paper 5"            paper with no zonal variant
 *   21     → "Paper 2, variant 1"
 */
export function paperLabel(code) {
  const s = String(code ?? '')
  if (!/^[0-9]{2}$/.test(s)) return s ? `Paper ${s}` : ''
  if (isSequentialComponent(s)) return `Paper ${Number(s)}`
  const variant = variantOf(s)
  return variant == null ? `Paper ${s[0]}` : `Paper ${s[0]}, variant ${variant}`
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
 *
 * The ONLY check here is "two variants of the same paper" — you sit one
 * variant of Paper 3, not both 32 and 33. Mixing variants ACROSS papers
 * (32 with 41, say) is deliberately NOT flagged: the "one region, one
 * last digit for everything" rule doesn't hold in practice — Cambridge
 * publishes thresholds for plenty of mixed-variant combinations, and
 * students genuinely sit them.
 *
 * Sequential components need no check: they carry no variant, and two of
 * them (speaking + writing, say) are two required papers, not a clash —
 * paperNumber already excludes them here.
 */
export function checkSelection(codes) {
  const out = []
  if (codes.length === 0) return out

  const dupes = duplicatePapers(codes).filter((p) => !isSequentialComponent(p))
  if (dupes.length > 0) {
    out.push(
      `You've picked more than one variant of Paper ${dupes.join(' and ')}. ` +
      `You only sit one variant of each paper.`,
    )
  }

  return out
}
