import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchSyllabuses, fetchComponents } from '../lib/adapters'
import { getMyComponents, setMyComponents, getSessions, logAttempt } from '../lib/queries'
import { readGuestPicks, writeGuestPicks } from '../lib/guestPicks'
import SubjectPicker from '../components/SubjectPicker'

/**
 * Two-step onboarding.
 *
 * Step 1 shows every subject at once rather than making the student
 * cycle a dropdown — most people sit three or four subjects and want
 * to tick them in one pass.
 *
 * Step 2 asks for a single mark, because a predictor with no attempts
 * is a dead end and the fastest way out of it is one number.
 */
export default function Welcome({ user }) {
  const [step, setStep] = useState(1)
  const [syllabuses, setSyllabuses] = useState([])
  const [byCode, setByCode] = useState({})     // syllabusCode -> components[]
  const [picked, setPicked] = useState(() => new Set())

  const [sessions, setSessions] = useState([])
  const [firstId, setFirstId] = useState('')
  const [sessionId, setSessionId] = useState('')
  const [rawMark, setRawMark] = useState('')

  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const navigate = useNavigate()

  useEffect(() => {
    // Step 1 is open to logged-out visitors: syllabuses and sessions read
    // fine anon, and a guest's picks come from localStorage rather than
    // user_components (RLS-scoped to auth.uid()).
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
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
    // Mount-only; signing in mid-onboarding routes back through here fresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const pickedList = useMemo(() => {
    const all = Object.values(byCode).flat()
    return all.filter((c) => picked.has(String(c.id)))
  }, [byCode, picked])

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

    // Guest: stash the picks on this device and send them to sign in.
    // After auth they land back here, picks already folded into the
    // account (reconcileGuestPicks), ready for step 2.
    if (!user?.id) {
      writeGuestPicks([...picked])
      navigate('/auth', { state: { from: { pathname: '/welcome' } } })
      return
    }

    setBusy(true); setError(null)
    try {
      await setMyComponents(user.id, [...picked].map(Number))
      setFirstId(String(pickedList[0]?.id ?? ''))
      setStep(2)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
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
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  if (loading) return <div className="page"><p className="notice">Loading&hellip;</p></div>

  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Step {step} of 2</p>
        <h1>{step === 1 ? 'Which papers do you sit?' : 'Now one mark'}</h1>
        <p className="lede">
          {step === 1
            ? 'Tick the ones you actually sit. Everything else on Threshold is built off this answer.'
            : 'One paper is enough to start. It gets sharp at four.'}
        </p>
      </header>

      {error && <p className="notice notice--error">{error}</p>}

      {step === 1 && (
        <>
          <SubjectPicker
            syllabuses={syllabuses}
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
            <button className="btn btn--auto" onClick={savePapers} disabled={busy}>
              {busy ? 'Saving\u2026' : user ? 'Next' : 'Next: sign in to save'}
            </button>
          </div>
        </>
      )}

      {step === 2 && (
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
              {busy ? 'Saving\u2026' : 'Done'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

