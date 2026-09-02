import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchSyllabuses, fetchComponents } from '../lib/adapters'
import { getMyComponents, setMyComponents, getSessions, logAttempt } from '../lib/queries'
import { checkSelection, componentDescription } from '../lib/combinations'

/**
 * Two-step onboarding.
 *
 * Step 1 shows every subject at once rather than making the student
 * cycle a dropdown â€” most people sit three or four subjects and want
 * to tick them in one pass.
 *
 * Step 2 asks for a single mark, because a predictor with no attempts
 * is a dead end and the fastest way out of it is one number.
 */
export default function Welcome({ user }) {
  const [step, setStep] = useState(1)
  const [syllabuses, setSyllabuses] = useState([])
  const [byCode, setByCode] = useState({})     // syllabusCode -> components[]
  const [open, setOpen] = useState(null)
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
    Promise.all([fetchSyllabuses(), getMyComponents(), getSessions()])
      .then(async ([syl, mine, ss]) => {
        setSyllabuses(syl)
        setSessions(ss ?? [])
        setPicked(new Set((mine ?? []).map((c) => String(c.id))))
        // Load every subject's papers up front â€” five small queries.
        const entries = await Promise.all(
          syl.map(async (s) => [s.code, await fetchComponents(s.code)]),
        )
        setByCode(Object.fromEntries(entries))
        if (syl.length > 0) setOpen(syl[0].code)
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  const pickedList = useMemo(() => {
    const all = Object.values(byCode).flat()
    return all.filter((c) => picked.has(String(c.id)))
  }, [byCode, picked])

  // Variant clashes are per subject: 9709/11 with 9702/32 is fine,
  // 9709/11 with 9709/32 is not.
  const warnings = useMemo(() => {
    const out = []
    for (const s of syllabuses) {
      const codes = (byCode[s.code] ?? [])
        .filter((c) => picked.has(String(c.id)))
        .map((c) => String(c.component_code))
      for (const msg of checkSelection(codes)) out.push(`${s.code}: ${msg}`)
    }
    return out
  }, [syllabuses, byCode, picked])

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
    setBusy(true); setError(null)
    try {
      await setMyComponents(user.id, [...picked].map(Number))
      setFirstId(String(pickedList[0]?.id ?? ''))
      setStep(2)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  async function saveFirstMark() {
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
          {syllabuses.map((s) => {
            const comps = byCode[s.code] ?? []
            const n = comps.filter((c) => picked.has(String(c.id))).length
            const isOpen = open === s.code
            return (
              <section key={s.code} className="subject">
                <button
                  className={`subject__head ${isOpen ? 'is-open' : ''}`}
                  onClick={() => setOpen(isOpen ? null : s.code)}
                >
                  <span className="subject__code">{s.code}</span>
                  <span className="subject__name">{s.name}</span>
                  <span className="subject__count">
                    {n > 0 ? `${n} picked` : ''}
                  </span>
                  <span className="subject__chev">{isOpen ? '\u2212' : '+'}</span>
                </button>

                {isOpen && (
                  <ul className="picker">
                    {comps.map((c) => {
                      const on = picked.has(String(c.id))
                      return (
                        <li key={c.id}>
                          <label className={`picker__row ${on ? 'is-on' : ''}`}>
                            <input type="checkbox" checked={on} onChange={() => toggle(c.id)} />
                            <span className="picker__code">Paper {c.component_code}</span>
                            <span className="picker__name">{componentDescription(c)}</span>
                            <span className="picker__max">
                              {c.max_raw_mark ? `/${c.max_raw_mark}` : ''}
                            </span>
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            )
          })}

          {warnings.length > 0 && (
            <div className="warn">
              {warnings.map((w, i) => <p key={i}>{w}</p>)}
            </div>
          )}

          <div className="picker__actions">
            <p className="picker__count">
              {picked.size === 0
                ? 'Nothing ticked yet'
                : `${picked.size} paper${picked.size === 1 ? '' : 's'} selected`}
            </p>
            <button className="btn btn--auto" onClick={savePapers} disabled={busy}>
              {busy ? 'Saving\u2026' : 'Next'}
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

