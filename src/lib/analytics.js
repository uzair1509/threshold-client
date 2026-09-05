import { sb } from './supabase'

// ===============================================================
// Minimal self-hosted analytics — direct inserts into the `events`
// table (see sql/2026-09-05-analytics-events.sql). No third-party
// library, no batching, no client-side dedup: this is meant to be
// simple enough to read in one sitting.
//
// Events fired today: page_view, signup_started, signup_completed,
// syllabus_selected (metadata: { syllabus_code }).
//
// Reserved for Parts 4/5 of finishing-threshold.md, not wired up yet
// because those pages don't exist: tutor_dashboard_signup,
// book_donation_submitted. Call trackEvent() with these names once
// the tutor signup form / book donation form exist.
// ===============================================================

const UTM_KEY = 'threshold:utm'

/**
 * Capture utm_source/utm_medium/utm_campaign from the URL on the
 * first page of the visit and stash them in sessionStorage. Later
 * pages in the same tab keep attributing to that first touch even
 * once the query params are gone from the address bar.
 *
 * A no-op past the first call in a session — an existing value is
 * never overwritten, so a mid-visit link with no (or different) utm
 * params can't reassign credit for a signup that started elsewhere.
 */
export function captureUtm() {
  try {
    if (sessionStorage.getItem(UTM_KEY)) return
    const params = new URLSearchParams(window.location.search)
    const utm = {
      utm_source: params.get('utm_source'),
      utm_medium: params.get('utm_medium'),
      utm_campaign: params.get('utm_campaign'),
    }
    if (utm.utm_source || utm.utm_medium || utm.utm_campaign) {
      sessionStorage.setItem(UTM_KEY, JSON.stringify(utm))
    }
  } catch (e) {
    // Private browsing / storage disabled — attribution is best-effort.
    console.warn('[threshold] captureUtm failed', e)
  }
}

function storedUtm() {
  try {
    const raw = sessionStorage.getItem(UTM_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

/**
 * Fire-and-forget insert into `events`. Never throws — analytics must
 * never be the reason a real user action fails. `metadata` holds
 * whatever is specific to this event (e.g. { syllabus_code }).
 */
export function trackEvent(eventName, metadata = {}) {
  const { utm_source, utm_medium, utm_campaign } = storedUtm()
  sb.from('events')
    .insert({
      event_name: eventName,
      utm_source: utm_source ?? null,
      utm_medium: utm_medium ?? null,
      utm_campaign: utm_campaign ?? null,
      metadata,
    })
    .then(({ error }) => {
      if (error) console.warn('[threshold] trackEvent failed', eventName, error)
    })
}
