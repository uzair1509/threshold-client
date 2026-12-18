import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchSyllabuses, fetchComponents } from '../lib/adapters'
import { getMyComponents, setMyComponents } from '../lib/queries'
import { readGuestPicks, writeGuestPicks } from '../lib/guestPicks'
import { readLevel, writeLevel, syllabusLevel } from '../lib/level'
import SubjectPicker from '../components/SubjectPicker'
import LevelToggle from '../components/LevelToggle'
import { friendlyError } from '../lib/errors'
import { trackEvent } from '../lib/analytics'

/**
 * The standalone My-subjects page. Same picker as onboarding step 2
 * (see SubjectPicker) — a student sits specific papers, not whole
 * syllabuses, so this only ever stores the components they tick.
 *
 * The O/A toggle is a view filter only: `picked` always holds the
 * student's papers across BOTH levels (seeded once from storage on
 * mount), so switching level and saving never drops the level you
 * aren't looking at.
 */
export default function Subjects({ user }) {
  const [syllabuses, setSyllabuses] = useState([])
  const [byCode, setByCode] = useState({})     // syllabusCode -> components[]

  // Selected component ids, as strings, across every subject and level.
  const [picked, setPicked] = useState(() => new Set())
  const [level, setLevel] = useState(() => readLevel() ?? 'A')

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)
  const [syncing, setSyncing] = useState(false)
  // True once `picked` already includes the account's saved papers.
  const seededWithUser = useRef(false)

  const navigate = useNavigate()

  // Existing selection, so revisiting the page doesn't wipe it. Logged
  // out, that selection lives in this device's localStorage instead of
  // user_components (which is RLS-scoped to auth.uid()).
  useEffect(() => {
    let live = true
    seededWithUser.current = Boolean(user)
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
      .catch((e) => live && setError(friendlyError(e, "Couldn't load your subjects. Try again.")))
      .finally(() => live && setLoading(false))
    return () => { live = false }
    // Mount-only; a later sign-in is merged by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The session can arrive after this page mounted (App restores it
  // asynchronously, or the student signs in elsewhere). The mount load
  // above only used the account when `user` was already set, so when it
  // goes from null to set, pull the account's papers in and UNION them
  // with what is on screen — replacing would throw away picks the visitor
  // ticked while signed out.
  useEffect(() => {
    if (!user?.id || seededWithUser.current) return undefined
    let live = true
    setSyncing(true)
    getMyComponents()
      .then((mine) => {
        if (!live) return
        setPicked((prev) => {
          const next = new Set(prev)
          for (const c of mine ?? []) next.add(String(c.id))
          return next
        })
        seededWithUser.current = true
      })
      .catch((e) => console.warn('[threshold] could not merge your saved subjects after sign-in', e))
      .finally(() => live && setSyncing(false))
    return () => { live = false }
  }, [user?.id])

  // Only the current level's subjects reach the picker; switching is a
  // pure React re-filter, no reload and no save.
  const shownSyllabuses = useMemo(
    () => syllabuses.filter((s) => syllabusLevel(s) === level),
    [syllabuses, level],
  )

  // Picks that belong to the level currently on screen — for the count.
  const shownPickedCount = useMemo(() => {
    const visible = new Set(
      shownSyllabuses.flatMap((s) => (byCode[s.code] ?? []).map((c) => String(c.id))),
    )
    let n = 0
    for (const id of picked) if (visible.has(id)) n++
    return n
  }, [shownSyllabuses, byCode, picked])

  function changeLevel(next) {
    if (next === level) return
    setLevel(next)
    writeLevel(next)
    setSaved(false)
  }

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
    // `picked` spans both levels, so saving it whole IS the merge: this
    // level's edits union the other level's untouched picks. Never filter
    // it down to the visible level or the hidden one gets wiped.
    const all = [...picked]

    const syllabusCodes = new Set(
      Object.values(byCode)
        .flat()
        .filter((c) => picked.has(String(c.id)))
        .map((c) => c.syllabus_code),
    )
    for (const syllabus_code of syllabusCodes) trackEvent('syllabus_selected', { syllabus_code })

    if (!user?.id) {
      // Guest: keep the picks on this device. They move into the account
      // automatically on first sign-in (reconcileGuestPicks).
      writeGuestPicks(all)
      setError(null)
      setSaved(true)
      return
    }
    setSaving(true)
    setError(null)
    try {
      await setMyComponents(user.id, all.map(Number))
      setSaved(true)
    } catch (e) {
      setError(friendlyError(e, "Couldn't save your subjects. Try again."))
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

  const levelWord = level === 'A' ? 'A Level' : 'O Level'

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

      <LevelToggle level={level} onChange={changeLevel} />

      {level === 'O' && (
        <div className="warn">
          <p>
            More O-level subjects are on the way — right now only a handful
            have full boundary data. A-level coverage is complete.
          </p>
        </div>
      )}

      <SubjectPicker
        syllabuses={shownSyllabuses}
        componentsByCode={byCode}
        picked={picked}
        onToggle={toggle}
      />

      <div className="picker__actions">
        <p className="picker__count">
          {shownPickedCount === 0
            ? `No ${levelWord} papers picked yet`
            : `${shownPickedCount} ${levelWord} paper${shownPickedCount === 1 ? '' : 's'} selected`}
        </p>
        <button
          className="btn btn--auto"
          onClick={save}
          disabled={saving || saved || syncing}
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
