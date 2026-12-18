/**
 * Onboarding step 1 ("Which papers do you sit?") is open to logged-out
 * visitors. A guest's picks can't go in `user_components` — that table is
 * RLS-scoped to auth.uid() — so they're held here, in this device's
 * localStorage, and pushed into the account by reconcilePendingComponents()
 * the first time the visitor signs in.
 *
 * Value shape: JSON array of component ids (numbers).
 */

const KEY = 'threshold:pending-components'

/** Component ids the guest has ticked on this device, or []. */
export function readGuestPicks() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? arr.map(Number).filter(Number.isFinite) : []
  } catch (e) {
    console.warn('[threshold] could not read the subjects picked on this device', e)
    return []
  }
}

export function writeGuestPicks(ids) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...ids].map(Number)))
  } catch (e) {
    // private mode / quota — the picks just won't survive a reload
    console.warn('[threshold] could not store the picked subjects on this device', e)
  }
}

export function clearGuestPicks() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}
