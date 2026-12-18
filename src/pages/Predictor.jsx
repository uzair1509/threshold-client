import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  getMyComponents,
  getSessions,
  getTopicsForComponent,
  getMyAttempts,
  logAttempt,
  deleteAttempt,
  gradeForMark,
} from '../lib/queries'
import { componentDescription } from '../lib/combinations'
import { summarisePrediction, timedMean } from '../lib/predictor'
import { friendlyError } from '../lib/errors'

export default function Predictor({ user }) {
  const [mine, setMine] = useState([])
  const [sessions, setSessions] = useState([])
  const [componentId, setComponentId] = useState('')

  const [attempts, setAttempts] = useState([])
  const [boundaries, setBoundaries] = useState([])
  const [boundariesReady, setBoundariesReady] = useState(false)
  const [topics, setTopics] = useState([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // --- entry form state ---
  const [sessionId, setSessionId] = useState('')
  const [rawMark, setRawMark] = useState('')
  const [timed, setTimed] = useState(true)
  const [losses, setLosses] = useState({})     // topicId -> marks
  const [saving, setSaving] = useState(false)
  const [confirmId, setConfirmId] = useState(null)   // attempt pending delete-confirm

  const component = mine.find((c) => String(c.id) === String(componentId))
  const maxMark = component?.max_raw_mark

  useEffect(() => {
    let live = true
    Promise.all([getMyComponents(), getSessions()])
      .then(([cs, ss]) => {
        if (!live) return
        setMine(cs ?? [])
        setSessions(ss ?? [])
        if ((cs ?? []).length > 0) setComponentId(String(cs[0].id))
      })
      .catch((e) => live && setError(friendlyError(e, "Couldn't load your papers. Try again.")))
      .finally(() => live && setLoading(false))
    return () => { live = false }
  }, [])

  // Reload everything tied to the chosen paper.
  useEffect(() => {
    if (!componentId) return
    setError(null)
    setLosses({})
    refresh(componentId)
    if (component?.syllabus_code && component?.paper_number) {
      getTopicsForComponent(component.syllabus_code, component.paper_number)
        .then(setTopics)
        .catch((e) => {
          console.warn('[threshold] could not load the topic list for this paper', e)
          setTopics([])
        })
    } else {
      setTopics([])
    }
  }, [componentId, component?.syllabus_code, component?.paper_number])

  async function refresh(id) {
    setBoundariesReady(false)
    try {
      const att = await getMyAttempts(Number(id))
      setAttempts(att ?? [])
      // Look the per-session boundary table up at the same timed mean
      // the forecast reports as "Average" — not my_component_summary.
      // mean_mark, which blends untimed practice into the average (C6).
      const mean = timedMean(att)
      setBoundaries(Number.isFinite(mean) ? await gradeForMark(Number(id), Math.round(mean)) : [])
      setBoundariesReady(true)
    } catch (e) {
      setError(friendlyError(e, "Couldn't load your marks. Try again."))
    }
  }

  const forecast = useMemo(
    () => summarisePrediction(attempts, boundaries, { maxRawMark: maxMark }),
    [attempts, boundaries, maxMark],
  )

  async function save() {
    setError(null)
    if (!user?.id) { setError('Your session expired — sign in again to save this.'); return }
    const mark = Number(rawMark)
    if (!componentId || !sessionId) { setError('Pick a paper and a session.'); return }
    if (!Number.isFinite(mark) || mark < 0) { setError('Enter the mark you scored.'); return }
    if (maxMark && mark > maxMark) { setError(`That paper is out of ${maxMark}.`); return }

    const topicLosses = Object.entries(losses)
      .map(([topicId, v]) => ({ topicId: Number(topicId), marksLost: Number(v) }))
      .filter((t) => Number.isFinite(t.marksLost) && t.marksLost > 0)

    const claimed = topicLosses.reduce((a, t) => Number(a) + Number(t.marksLost), 0)
    if (maxMark && claimed > maxMark - mark) {
      setError(`You dropped ${maxMark - mark} marks but accounted for ${claimed}.`)
      return
    }

    setSaving(true)
    try {
      await logAttempt({
        userId: user.id,
        componentId: Number(componentId),
        sessionId: Number(sessionId),
        rawMark: mark,
        timed,
        topicLosses,
      })
      setRawMark('')
      setLosses({})
      await refresh(componentId)
    } catch (e) {
      setError(friendlyError(e, "Couldn't save your mark. Try again."))
    } finally {
      setSaving(false)
    }
  }

  async function remove(id) {
    setConfirmId(null)
    try {
      await deleteAttempt(id)
      await refresh(componentId)
    } catch (e) {
      setError(friendlyError(e, "Couldn't delete that attempt. Try again."))
    }
  }

  if (loading) return <div className="page"><p className="notice">Loading&hellip;</p></div>

  if (mine.length === 0) {
    return (
      <div className="page">
        <header className="masthead">
          <p className="eyebrow">My marks</p>
          <h1>Pick your subjects first</h1>
          <p className="lede">
            Threshold forecasts one paper at a time, so it needs your list
            before it can tell you anything. About ten seconds, and only once.
          </p>
        </header>
        <Link className="btn btn--auto" to="/subjects">Pick my subjects</Link>
      </div>
    )
  }

  const dropped = maxMark && rawMark !== '' ? maxMark - Number(rawMark) : null
  const claimed = Object.values(losses).reduce((a, v) => Number(a) + (Number(v) || 0), 0)

  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">My marks</p>
        <h1>What your marks are actually worth</h1>
        <p className="lede">
          Log a paper. Threshold checks it against every session Cambridge
          has ever published for it.
        </p>
      </header>

      <div className="controls">
        <label className="field">
          <span>Paper</span>
          <select value={componentId} onChange={(e) => setComponentId(e.target.value)}>
            {mine.map((c) => {
              const desc = componentDescription(c)
              return (
                <option key={c.id} value={c.id}>
                  {c.syllabus_code}/{c.component_code} {desc ? `- ${desc}` : ''}
                </option>
              )
            })}
          </select>
        </label>
      </div>

      {error && <p className="notice notice--error">{error}</p>}

      {/* ---------- forecast ---------- */}
      <section>
        <h2 className="section-title">
          Forecast
          <span className="section-note">
            {forecast.n} timed attempt{forecast.n === 1 ? '' : 's'}
          </span>
        </h2>

        {forecast.stage !== 'full' ? (
          <div className="panel">
            <p className="panel__note">{forecast.note}</p>
          </div>
        ) : (
          <div className="stats">
            <Stat label="Average" value={forecast.mean} sub={maxMark ? `out of ${maxMark}` : ''} />
            <Stat label="Spread" value={forecast.sd == null ? '—' : `±${forecast.sd}`} sub="marks" />
            <Stat
              label="Trend"
              value={forecast.trend > 0 ? `+${forecast.trend}` : forecast.trend}
              sub="lately vs early on"
            />
            <Stat
              label="Most often"
              value={forecast.modalGrade ? forecast.modalGrade.toUpperCase() : '—'}
              sub="what that mark gets"
            />
          </div>
        )}

        {boundariesReady && forecast.stage !== 'empty' && boundaries.length === 0 && (
          <p className="footnote">
            No grade boundaries are published for this paper yet, so there is
            nothing to check your average against. That is normal for a new
            syllabus; your marks are still saved.
          </p>
        )}

        {forecast.stage === 'provisional' && boundaries.length > 0 && (
          <>
            <div className="table-wrap">
              <table className="thresholds">
                <thead>
                  <tr>
                    <th scope="col">Session</th>
                    <th scope="col">That mark</th>
                    <th scope="col">To next grade</th>
                  </tr>
                </thead>
                <tbody>
                  {boundaries.map((b) => (
                    <tr key={b.session_id}>
                      <th scope="row">{b.series} {b.year}</th>
                      <td>{b.grade ? `Grade ${String(b.grade).toUpperCase()}` : 'Below E'}</td>
                      <td>{b.margin > 0 ? `${b.margin}` : '0'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="footnote">
              That mark reached grade A in{' '}
              {boundaries.filter((b) => b.grade === 'a').length} of {boundaries.length}{' '}
              past sessions. Log {Math.max(0, 4 - forecast.n)} more timed attempt
              {4 - forecast.n === 1 ? '' : 's'} for an average, a spread and a trend.
            </p>
          </>
        )}

        {forecast.stage === 'full' && boundaries.length > 0 && (
          <p className="footnote">
            That average cleared grade a in{' '}
            {Math.round((forecast.gradeShareA ?? 0) * boundaries.length)} of{' '}
            {boundaries.length} past sessions. That's what happened before. It isn't a promise about your
            session.{' '}
            {forecast.marksToNext.n > 0 &&
              `Next grade up is ${forecast.marksToNext.mean} marks away on average (${forecast.marksToNext.min}–${forecast.marksToNext.max} depending on the session).`}
          </p>
        )}

        {forecast.excludedUntimed > 0 && (
          <p className="footnote">
            {forecast.excludedUntimed} untimed attempt
            {forecast.excludedUntimed === 1 ? ' is' : 's are'} excluded — a paper done in your own time
            isn't a mark.
          </p>
        )}
      </section>

      {/* ---------- log an attempt ---------- */}
      <section>
        <h2 className="section-title">Log an attempt</h2>

        <div className="controls">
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
              type="number" inputMode="numeric" min="0" max={maxMark ?? undefined}
              value={rawMark}
              placeholder={maxMark ? `out of ${maxMark}` : ''}
              onChange={(e) => setRawMark(e.target.value)}
            />
          </label>

          <label className="field">
            <span>Conditions</span>
            <select value={timed ? 'timed' : 'untimed'} onChange={(e) => setTimed(e.target.value === 'timed')}>
              <option value="timed">Timed</option>
              <option value="untimed">Untimed</option>
            </select>
          </label>
        </div>

        {topics.length > 0 && dropped > 0 && (
          <>
            <h3 className="section-title">
              Where did the {dropped} marks go?
              <span className="section-note">
                {claimed} of {dropped} accounted for
              </span>
            </h3>
            <ul className="picker">
              {topics.map((t) => (
                <li key={t.id}>
                  <label className="picker__row">
                    <span className="picker__code">{t.syllabus_ref}</span>
                    <span className="picker__name">{t.name}</span>
                    <input
                      className="picker__num"
                      type="number" min="0" max={dropped}
                      value={losses[t.id] ?? ''}
                      placeholder="0"
                      onChange={(e) =>
                        setLosses((p) => ({ ...p, [t.id]: e.target.value }))
                      }
                    />
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="picker__actions">
          <p className="picker__count">
            {topics.length === 0
              ? 'No topic list for this paper yet'
              : 'Skip the topics if you cannot remember'}
          </p>
          <button className="btn btn--auto" onClick={save} disabled={saving}>
            {saving ? 'Saving…' : 'Save it'}
          </button>
        </div>
      </section>

      {/* ---------- history ---------- */}
      {attempts.length > 0 && (
        <section>
          <h2 className="section-title">
            Everything you've logged
            <span className="section-note">{attempts.length} papers</span>
          </h2>
          <div className="table-wrap">
            <table className="thresholds">
              <thead>
                <tr>
                  <th scope="col">Session</th>
                  <th scope="col">Mark</th>
                  <th scope="col">Conditions</th>
                  <th scope="col">Logged</th>
                  <th scope="col"></th>
                </tr>
              </thead>
              <tbody>
                {attempts.map((a) => (
                  <tr key={a.id}>
                    <th scope="row">
                      {a.exam_sessions
                        ? `${a.exam_sessions.series} ${a.exam_sessions.year}`
                        : '—'}
                    </th>
                    <td>{a.raw_mark}{maxMark ? `/${maxMark}` : ''}</td>
                    <td>{a.timed ? 'Timed' : 'Untimed'}</td>
                    <td>{a.taken_at ? String(a.taken_at).slice(0, 10) : '—'}</td>
                    <td>
                      {confirmId === a.id ? (
                        <>
                          Remove?{' '}
                          <button className="linkish linkish--inline" onClick={() => remove(a.id)}>
                            yes
                          </button>
                          {' / '}
                          <button className="linkish linkish--inline" onClick={() => setConfirmId(null)}>
                            no
                          </button>
                        </>
                      ) : (
                        <button className="linkish linkish--inline" onClick={() => setConfirmId(a.id)}>
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}

function Stat({ label, value, sub }) {
  return (
    <div className="stat">
      <p className="stat__label">{label}</p>
      <p className="stat__value">{value ?? '—'}</p>
      <p className="stat__sub">{sub}</p>
    </div>
  )
}


