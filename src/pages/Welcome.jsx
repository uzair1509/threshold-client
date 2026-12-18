import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchSyllabuses, fetchComponents } from '../lib/adapters'
import { getMyComponents, setMyComponents, getSessions, logAttempt } from '../lib/queries'
import { readGuestPicks, writeGuestPicks } from '../lib/guestPicks'
import { readLevel, writeLevel, syllabusLevel } from '../lib/level'
import SubjectPicker from '../components/SubjectPicker'
import { friendlyError } from '../lib/errors'
import { trackEvent } from '../lib/analytics'

/**
 * Three-step onboarding.
 *
 * Step 1 asks O Level or A Level — it decides which subjects the rest
 * of onboarding (and the whole app) shows. A device that has already
 * chosen skips straight to step 2.
 *
 * Step 2 shows every subject for that level at once rather than making
 * the student cycle a dropdown — most people sit three or four.
 *
 * Step 3 asks for a single mark, because a predictor with no attempts
 * is a dead end and the fastest way out of it is one number.
 */
export default function Welcome({ user }) {
  const [level, setLevel] = useState(() => readLevel())
  const [step, setStep] = useState(() => (readLevel() ? 2 : 1))

  const [syllabuses, setSyllabuses] = useState([])
  const [byCode, setByCode] = useState({})     // syllabusCode -> components[]
  const [picked, setPicked] = useState(() => new Set())

  const [sessions, setSessions] = useState([])
  const [firstId, setFirstId] = useState('')
  const [sessionId, setSessionId] = useState('')
  const [rawMark, setRawMark] = useState('')

  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState(null)
  // True once `picked` already includes the account's saved papers.
  const seededWithUser = useRef(false)

  const navigate = useNavigate()

  useEffect(() => {
    // Steps 1-2 are open to logged-out visitors: syllabuses and sessions
    // read fine anon, and a guest's picks come from localStorage rather
    // than user_components (RLS-scoped to auth.uid()).
    seededWithUser.current = Boolean(user)
    Promise.all([
      fetchSyllabuses(),
      user ? getMyComponents() : Promise.resolve(null),
      getSessions(),
    ])
      .then(async ([syl, mine, ss]) => {
        setSyllabuses(syl)
        setSessions(ss ?? [])
        setPicked(
          user
            ? new Set((mine ?? []).map((c) => String(c.id)))
            : new Set(readGuestPicks().map(String)),
        )
        // Load every subject's papers up front so search and the group
        // counts work without a round-trip per expand.
        const entries = await Promise.all(
          syl.map(async (s) => [s.code, await fetchComponents(s.code)]),
        )
        setByCode(Object.fromEntries(entries))
      })
      .catch((e) => setError(friendlyError(e, "Couldn't load subjects. Try again.")))
      .finally(() => setLoading(false))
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

  // Onboarding is single-level: only the chosen level's subjects show.
  const shownSyllabuses = useMemo(
    () => (level ? syllabuses.filter((s) => syllabusLevel(s) === level) : syllabuses),
    [syllabuses, level],
  )

  const pickedList = useMemo(() => {
    const all = Object.values(byCode).flat()
    return all.filter((c) => picked.has(String(c.id)))
  }, [byCode, picked])

  function chooseLevel(next) {
    setLevel(next)
    writeLevel(next)
    setStep(2)
  }

  function toggle(id) {
    setPicked((prev) => {
      const next = new Set(prev)
      const k = String(id)
      next.has(k) ? next.delete(k) : next.add(k)
      return next
    })
  }

  async function savePapers() {
    if (picked.size === 0) { setError('Pick at least one paper.'); return }

    const syllabusCodes = new Set(pickedList.map((c) => c.syllabus_code))
    for (const syllabus_code of syllabusCodes) trackEvent('syllabus_selected', { syllabus_code })

    // Guest: stash the picks on this device and send them to sign in.
    // After auth they land back here, picks already folded into the
    // account (reconcileGuestPicks), ready for step 3.
    if (!user?.id) {
      writeGuestPicks([...picked])
      navigate('/auth', { state: { from: { pathname: '/welcome' } } })
      return
    }

    setBusy(true); setError(null)
    try {
      await setMyComponents(user.id, [...picked].map(Number))
      setFirstId(String(pickedList[0]?.id ?? ''))
      setStep(3)
    } catch (e) { setError(friendlyError(e, "Couldn't save your subjects. Try again.")) } finally { setBusy(false) }
  }

  async function saveFirstMark() {
    if (!user?.id) { setError('Your session expired — sign in again to save this.'); return }
    const mark = Number(rawMark)
    const comp = pickedList.find((c) => String(c.id) === String(firstId))
    if (!firstId || !sessionId) { setError('Pick a paper and a session.'); return }
    if (!Number.isFinite(mark) || mark < 0) { setError('Enter your mark.'); return }
    if (comp?.max_raw_mark && mark > comp.max_raw_mark) {
      setError(`That paper is out of ${comp.max_raw_mark}.`); return
    }
    setBusy(true); setError(null)
    try {
      await logAttempt({
        userId: user.id,
        componentId: Number(firstId),
        sessionId: Number(sessionId),
        rawMark: mark,
        timed: true,
      })
      navigate('/predictor')
    } catch (e) { setError(friendlyError(e, "Couldn't save your mark. Try again.")) } finally { setBusy(false) }
  }

  if (loading) return <div className="page"><p className="notice">Loading&hellip;</p></div>

  const heading =
    step === 1 ? 'Which level are you studying?'
    : step === 2 ? 'Which papers do you sit?'
    : 'Now one mark'
  const lede =
    step === 1
      ? 'Pick one to start — it sets which subjects you’ll see. You can switch any time on the Subjects page, and doing both is fine.'
      : step === 2
        ? 'Tick the ones you actually sit. Everything else on Threshold is built off this answer.'
        : 'One paper is enough to start. It gets sharp at four.'

  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Step {step} of 3</p>
        <h1>{heading}</h1>
        <p className="lede">{lede}</p>
      </header>

      {error && <p className="notice notice--error">{error}</p>}

      {step === 1 && (
        <div className="level-choice">
          <button type="button" className="level-opt" onClick={() => chooseLevel('A')}>
            <span className="level-opt__title">A Level</span>
            <span className="level-opt__sub">AS &amp; A Level</span>
          </button>
          <button type="button" className="level-opt" onClick={() => chooseLevel('O')}>
            <span className="level-opt__title">O Level &amp; IGCSE</span>
            <span className="level-opt__sub">The stage before A Level</span>
          </button>
        </div>
      )}

      {step === 2 && (
        <>
          {level === 'O' && (
            <div className="warn">
              <p>
                More O-level subjects are on the way — right now only a
                handful have full boundary data. A-level coverage is complete.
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
              {picked.size === 0
                ? 'Nothing ticked yet'
                : `${picked.size} paper${picked.size === 1 ? '' : 's'} selected`}
            </p>
            <button className="btn btn--auto" onClick={savePapers} disabled={busy || syncing}>
              {busy ? 'Saving…' : user ? 'Next' : 'Next: sign in to save'}
            </button>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <div className="controls">
            <label className="field">
              <span>Paper</span>
              <select value={firstId} onChange={(e) => setFirstId(e.target.value)}>
                {pickedList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.syllabus_code}/{c.component_code}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Session</span>
              <select value={sessionId} onChange={(e) => setSessionId(e.target.value)}>
                <option value="">Which session?</option>
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>{s.series} {s.year}</option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Your mark</span>
              <input
                type="number" inputMode="numeric" min="0"
                value={rawMark}
                onChange={(e) => setRawMark(e.target.value)}
              />
            </label>
          </div>

          <div className="picker__actions">
            <button className="linkish linkish--inline" onClick={() => navigate('/predictor')}>
              I'll do this later
            </button>
            <button className="btn btn--auto" onClick={saveFirstMark} disabled={busy}>
              {busy ? 'Saving…' : 'Done'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
