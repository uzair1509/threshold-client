/**
 * Mark formatting shared by the pages.
 *
 * components.max_raw_mark / max_weighted_mark can be null (a component the
 * seed has not got a verified maximum for yet). Interpolating them
 * straight into a template gave "12/null".
 */

export const MAX_MARK_MISSING = 'max mark not available yet'

/** A usable maximum: a finite number above zero. */
export function hasMax(max) {
  return Number.isFinite(max) && max > 0
}

/** "12/20", or "12 (max mark not available yet)" when the maximum is unknown. */
export function markOutOf(mark, max) {
  return hasMax(max) ? `${mark}/${max}` : `${mark} (${MAX_MARK_MISSING})`
}

/** Weighting factor raw -> weighted, or null when either maximum is unknown. */
export function weightingFactor(maxRaw, maxWeighted) {
  return hasMax(maxRaw) && hasMax(maxWeighted) ? maxWeighted / maxRaw : null
}
