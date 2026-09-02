import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchSyllabuses, fetchComponents } from '../lib/adapters'
import { getMyComponents, setMyComponents } from '../lib/queries'
import { readGuestPicks, writeGuestPicks } from '../lib/guestPicks'
import SubjectPicker from '../components/SubjectPicker'

/**
 * The standalone My-subjects page. Same picker as onboarding step 1
 * (see SubjectPicker) — a student sits specific papers, not whole
 * syllabuses, so this only ever stores the components they tick.
 */
export default function Subjects({ user }) {
  const [syllabuses, setSyllabuses] = useState([])
  const [byCode, setByCode] = useState({})     // syllabusCode -> components[]

  // Selected component ids, as strings, across every subject.
  const [picked, setPicked] = useState(() => new Set())

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)

  const navigate = useNavigate()

  // Existing selection, so revisiting the page doesn't wipe it. Logged
  // out, that selection lives in this device's localStorage instead of
  // user_components (which is RLS-scoped to auth.uid()).
  useEffect(() => {
    let live = true
    Promise.all([fetchSyllabuses(), user ? getMyComponents() : Promise.resolve(null)])
      .then(async ([syl, mine]) => {
        if (!live) return
        setSyllabuses(syl)
        setPicked(
          user
            ? new Set((mine ?? []).map((c) => String(c.id)))
            : new Set(readGuestPicks().map(String)),
        )
        const entries = await Promise.all(
          syl.map(async (s) => [s.code, await fetchComponents(s.code)]),
        )
        if (live) setByCode(Object.fromEntries(entries))
      })
      .catch((e) => live && setError(e.message))
      .finally(() => live && setLoading(false))
    return () => { live = false }
    // Mount-only: signing in while on this page is handled by a reload,
    // not a live refresh, so we don't race the guest-picks reconcile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function toggle(id) {
    setSaved(false)
    setPicked((prev) => {
      const next = new Set(prev)
      const key = String(id)
      next.has(key) ? next.delete(key) : next.add(key)
      return next
    })
  }

  async function save() {
    if (!user?.id) {
      // Guest: keep the picks on this device. They move into the account
      // automatically on first sign-in (reconcileGuestPicks).
      writeGuestPicks([...picked])
      setError(null)
      setSaved(true)
      return
    }
    setSaving(true)
    setError(null)
    try {
      await setMyComponents(user.id, [...picked].map(Number))
      setSaved(true)
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="page">
        <p className="notice">Loading your subjects…</p>
      </div>
    )
  }

  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">My subjects</p>
        <h1>Pick what you sit</h1>
        <p className="lede">
          Search or open a group, then tick only the papers you actually
          take. You can come back and change these any time.
        </p>
      </header>

      {error && <p className="notice notice--error">{error}</p>}

      <SubjectPicker
        syllabuses={syllabuses}
        componentsByCode={byCode}
        picked={picked}
        onToggle={toggle}
      />

      <div className="picker__actions">
        <p className="picker__count">
          {picked.size === 0
            ? 'Nothing picked yet'
            : `${picked.size} paper${picked.size === 1 ? '' : 's'} selected`}
        </p>
        <button
          className="btn btn--auto"
          onClick={save}
          disabled={saving || saved}
        >
          {saving ? 'Saving…' : saved ? 'Saved' : 'Save my subjects'}
        </button>
      </div>

      {saved && user && (
        <div className="picker__next">
          <p className="picker__next-note">
            Paper list saved. Next, log a mark to get a forecast.
          </p>
          <button className="btn" onClick={() => navigate('/predictor')}>
            Go to my marks &rarr;
          </button>
        </div>
      )}

      {saved && !user && (
        <div className="picker__next">
          <p className="picker__next-note">
            Saved on this device. Sign in and your papers move to your
            account automatically — nothing to re-pick.
          </p>
          <button
            className="btn"
            onClick={() => navigate('/auth', { state: { from: { pathname: '/predictor' } } })}
          >
            Sign in to keep these &rarr;
          </button>
        </div>
      )}
    </div>
  )
}
