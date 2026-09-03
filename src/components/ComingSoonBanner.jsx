import { useEffect, useState } from 'react'

const KEY = 'threshold:dismissed-coming-soon-banner'

function alreadyDismissed() {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Homepage-only announcement strip. Sits in flow directly under the nav
 * and above the hero — an inline band, never an overlay, so it just
 * nudges the page down. Same yellow/ink pairing as the `.warn` banners.
 *
 * Entrance: collapsed → open (grid-rows 0fr→1fr + fade) on first paint.
 * Dismissal: the reverse collapse, then unmount; the choice is kept in
 * localStorage so it stays gone across sessions. Under
 * prefers-reduced-motion the global transition kill turns both into an
 * instant show/hide, which is fine.
 */
export default function ComingSoonBanner() {
  const [gone, setGone] = useState(alreadyDismissed)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (gone) return
    // Two frames so the browser paints the collapsed state before we
    // flip to open — otherwise there's no transition to animate.
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setOpen(true))
    })
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
    }
  }, [gone])

  if (gone) return null

  function dismiss() {
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      /* private mode / storage disabled — collapse anyway for this session */
    }
    setOpen(false)
    window.setTimeout(() => setGone(true), 320)
  }

  return (
    <div className={`coming-soon ${open ? 'is-open' : ''}`} role="region" aria-label="Site announcement">
      <div className="coming-soon__inner">
        <div className="coming-soon__bar">
          <p className="coming-soon__msg">
            O-levels and more exam sessions are on the way &mdash; thresholds
            only get more complete from here.
          </p>
          <button
            type="button"
            className="coming-soon__x"
            aria-label="Dismiss announcement"
            onClick={dismiss}
          >
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <line x1="3" y1="3" x2="13" y2="13" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              <line x1="13" y1="3" x2="3" y2="13" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}
