/**
 * The student's exam level — 'A' (AS & A Level) or 'O' (O Level, with
 * IGCSE folded in). Chosen once in onboarding, switchable any time from
 * the toggle on the Subjects page.
 *
 * It's a view preference, not account data: which slice of the subject
 * list to show. So it lives only in this device's localStorage and
 * behaves identically whether or not anyone is signed in — same call as
 * guestPicks, no table, no migration.
 */

const KEY = 'threshold:level'

/** 'A' | 'O', or null when nobody has chosen on this device yet. */
export function readLevel() {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'A' || v === 'O' ? v : null
  } catch {
    return null
  }
}

export function writeLevel(level) {
  try {
    localStorage.setItem(KEY, level === 'O' ? 'O' : 'A')
  } catch (e) {
    // private mode / quota — the choice just won't survive a reload
    console.warn('[threshold] could not store the level choice on this device', e)
  }
}

/**
 * Which bucket a syllabus falls in. The toggle is binary, so anything
 * that isn't 'A Level' (O Level, IGCSE) counts as 'O'.
 */
export function syllabusLevel(syllabus) {
  return syllabus?.level === 'A Level' ? 'A' : 'O'
}
