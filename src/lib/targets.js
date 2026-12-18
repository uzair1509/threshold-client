/**
 * Target grade per subject, e.g. { '9709': 'b', '9702': 'a' }.
 *
 * The "My grade" page is behind auth, so the real store is the
 * `user_targets` table (see queries.js). This localStorage copy is the
 * guest-picks pattern: anything set before an account exists is held
 * here and folded in by reconcileGuestTargets() on first sign-in, and
 * every save writes here too so the two stay in step.
 *
 * Value shape: JSON object of syllabus code -> lowercase grade.
 */

const KEY = 'threshold:targets'
const GRADES = new Set(['a*', 'a', 'b', 'c', 'd', 'e'])

/** { [syllabusCode]: grade }, or {} — only well-formed entries survive. */
export function readTargets() {
  try {
    const obj = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (!obj || typeof obj !== 'object') return {}
    const out = {}
    for (const [code, grade] of Object.entries(obj)) {
      if (GRADES.has(grade)) out[String(code)] = grade
    }
    return out
  } catch (e) {
    console.warn('[threshold] could not read the targets stored on this device', e)
    return {}
  }
}

/** Set (or, with a falsy grade, clear) the target for one subject. */
export function writeTarget(syllabusCode, grade) {
  try {
    const all = readTargets()
    if (grade && GRADES.has(grade)) all[syllabusCode] = grade
    else delete all[syllabusCode]
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch (e) {
    // private mode / quota — the choice just won't persist locally
    console.warn('[threshold] could not store the target on this device', e)
  }
}

export function clearTargets() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}
