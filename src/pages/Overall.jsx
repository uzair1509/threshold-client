import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  getMyComponents,
  getMyAttempts,
  syllabusForecast,
  getSyllabusCombinations,
} from '../lib/queries'
import { checkSelection } from '../lib/combinations'

const GRADE_ORDER = ['a*', 'a', 'b', 'c', 'd', 'e']

/**
 * Syllabus-level view.
 *
 * A* is awarded on the WEIGHTED total across every paper, so this is
 * the only place it can honestly appear. Each paper's mean raw mark is
 * scaled by its own weighting (only Paper 3 is ever scaled down) and
 * summed, then checked against every past session's A* line.
 */
export default function Overall() {
  const [mine, setMine] = useState([])
  const [attempts, setAttempts] = useState([])
  const [syllabus, setSyllabus] = useState('')
  const [rows, setRows] = useState([])
  const [available, setAvailable] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    // A* has to reflect exam-condition marks only, so this page averages
    // the raw `attempts` itself (timed rows) rather than reading
    // my_component_summary.mean_mark, which blends untimed practice in (C6).
    Promise.all([getMyComponents(), getMyAttempts()])
      .then(([cs, att]) => {
        setMine(cs ?? [])
        setAttempts(att ?? [])
        const codes = [...new Set((cs ?? []).map((c) => c.syllabus_code))]
        if (codes.length > 0) setSyllabus(codes[0])
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  const syllabuses = useMemo(
    () => [...new Set(mine.map((c) => c.syllabus_code))],
    [mine],
  )

  // Papers the student sits for the chosen syllabus, with their means.
  // `mean` here is the average of TIMED attempts only — an untimed
  // practice run is not an exam-condition mark and can't feed the A*
  // total (C6).
  const papers = useMemo(() => {
    return mine
      .filter((c) => c.syllabus_code === syllabus)
      .map((c) => {
        const marks = attempts
          .filter(
            (a) =>
              String(a.component_id) === String(c.id) &&
              a.timed &&
              Number.isFinite(a.raw_mark),
          )
          .map((a) => a.raw_mark)
        const mean = marks.length
          ? marks.reduce((sum, m) => sum + m, 0) / marks.length
          : null
        const weighting =
          c.max_raw_mark && c.max_weighted_mark
            ? c.max_weighted_mark / c.max_raw_mark
            : 1
        return {
          ...c,
          attempts: marks.length,
          mean,
          weighting,
          weighted: mean == null ? null : mean * weighting,
        }
      })
      .sort((a, b) => a.component_code.localeCompare(b.component_code))
  }, [mine, attempts, syllabus])

  const complete = papers.length > 0 && papers.every((p) => p.attempts > 0)
  const noMark = papers.filter((p) => !(p.attempts > 0))
  const weightedTotal = complete
    ? Math.round(papers.reduce((a, p) => a + p.weighted, 0))
    : null

  useEffect(() => {
    if (!syllabus) return
    getSyllabusCombinations(syllabus).then(setAvailable).catch((e) => {
      console.warn('[threshold] could not load published combinations', e)
      setAvailable([])
    })
  }, [syllabus])

  useEffect(() => {
    if (!complete || weightedTotal == null) { setRows([]); return }
    const codes = papers.map((p) => String(p.component_code))
    syllabusForecast(syllabus, codes, weightedTotal)
      .then(setRows)
      .catch((e) => setError(e.message))
  }, [syllabus, complete, weightedTotal])

  // One object per session, grades folded in.
  const sessions = useMemo(() => {
    const map = new Map()
    for (const r of rows) {
      if (!map.has(r.session_id)) {
        map.set(r.session_id, {
          id: r.session_id,
          series: r.series,
          year: r.year,
          max: r.max_weighted_mark,
          grades: {},
        })
      }
      map.get(r.session_id).grades[r.grade] = r.threshold
    }
    return [...map.values()]
  }, [rows])

  const maxWeighted = sessions[0]?.max ?? null

  // What grade the total would have earned, per session.
  const earned = sessions.map((s) => {
    for (const g of GRADE_ORDER) {
      if (s.grades[g] != null && weightedTotal >= s.grades[g]) return g
    }
    return 'u'
  })
  const aStarCount = earned.filter((g) => g === 'a*').length
  const aOrBetter = earned.filter((g) => g === 'a*' || g === 'a').length

  // A* lines actually published across these sessions. Some sessions
  // release a–e but no a*; if NONE carry one, the "A* line" stat and the
  // drift sentence have nothing to report (and would otherwise render
  // "Infinity–0" / "moved by -Infinity marks").
  const aStarLines = sessions.map((s) => s.grades['a*']).filter((v) => v != null)

  if (loading) return <div className="page"><p className="notice">Loading&hellip;</p></div>

  if (syllabuses.length === 0) {
    return (
      <div className="page">
        <header className="masthead">
          <p className="eyebrow">My grade</p>
          <h1>Pick your subjects first</h1>
          <p className="lede">
            Your A* depends on every paper together, so Threshold needs to
            know which ones you sit.
          </p>
        </header>
        <Link className="btn btn--auto" to="/subjects">Pick my subjects</Link>
      </div>
    )
  }

  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">My grade</p>
        <h1>Where your A* actually sits</h1>
        <p className="lede">
          A* comes off your weighted total across the whole subject, never
          off one paper. Here's your total, against every session on
          record.
        </p>
      </header>

      <div className="controls">
        <label className="field">
          <span>Subject</span>
          <select value={syllabus} onChange={(e) => setSyllabus(e.target.value)}>
            {syllabuses.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
      </div>

      {error && <p className="notice notice--error">{error}</p>}

      {/* ---- the papers that make up the total ---- */}
      <section>
        <h2 className="section-title">
          Your papers
          <span className="section-note">
            {complete ? 'all logged' : 'incomplete'}
          </span>
        </h2>

        <div className="table-wrap">
          <table className="thresholds">
            <thead>
              <tr>
                <th scope="col">Paper</th>
                <th scope="col">Timed avg</th>
                <th scope="col">Weighting</th>
                <th scope="col">Weighted</th>
              </tr>
            </thead>
            <tbody>
              {papers.map((p) => (
                <tr key={p.id}>
                  <th scope="row">{p.component_code}</th>
                  <td>
                    {p.mean == null
                      ? 'no timed run'
                      : `${Math.round(p.mean * 10) / 10}/${p.max_raw_mark}`}
                  </td>
                  <td>
                    {p.weighting === 1
                      ? '1:1'
                      : `${p.max_raw_mark}\u2192${p.max_weighted_mark}`}
                  </td>
                  <td>{p.weighted == null ? '\u00b7' : Math.round(p.weighted)}</td>
                </tr>
              ))}
              {complete && (
                <tr>
                  <th scope="row">Total</th>
                  <td></td>
                  <td></td>
                  <td className="is-earned">
                    {weightedTotal}{maxWeighted ? `/${maxWeighted}` : ''}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {!complete && noMark.length > 0 && (
        <p className="notice">
          Paper{noMark.length === 1 ? '' : 's'}{' '}
          {noMark.map((p) => p.component_code).join(', ')}{' '}
          {noMark.length === 1 ? 'needs' : 'need'} a timed mark. A* is your
          weighted total across every paper, and only exam-condition marks
          count towards it, so there's nothing to check until they all have
          one.{' '}
          <Link className="linkish linkish--inline" to="/predictor">Log a mark</Link>
        </p>
      )}

      {/* ---- what it would have earned ---- */}
      {complete && rows.length === 0 && available.length > 0 && (
        <>
          <div className="warn">
            <p>
              No published session matches this exact set of papers
              ({papers.map((p) => p.component_code).join(', ')}), so there is
              no A* line to check against.
            </p>
            {checkSelection(papers.map((p) => String(p.component_code))).map((w, i) => (
              <p key={i}>{w}</p>
            ))}
          </div>

          <h2 className="section-title">
            Combinations Cambridge publishes
            <span className="section-note">for {syllabus}</span>
          </h2>
          <ul className="combos">
            {available.map((c) => <li key={c}>{c}</li>)}
          </ul>
          <p className="footnote">
            Pick one of these in{' '}
            <Link className="linkish linkish--inline" to="/subjects">My subjects</Link>.
            The last digit is the variant, and your exam centre's region
            decides it &mdash; so every paper you sit shares the same one.
          </p>
        </>
      )}

      {complete && sessions.length > 0 && (
        <section>
          <h2 className="section-title">
            Against every session
            <span className="section-note">{sessions.length} on record</span>
          </h2>

          <div className="stats">
            <Stat label="A* sessions" value={`${aStarCount}/${sessions.length}`} sub="you'd have got it" />
            <Stat label="A or better" value={`${aOrBetter}/${sessions.length}`} sub="of the sessions on record" />
            {aStarLines.length > 0 && (
              <Stat
                label="A* line"
                value={`${Math.min(...aStarLines)}\u2013${Math.max(...aStarLines)}`}
                sub="kindest to cruellest"
              />
            )}
            <Stat label="Your total" value={weightedTotal} sub={maxWeighted ? `out of ${maxWeighted}` : ''} />
          </div>

          <div className="table-wrap">
            <table className="thresholds">
              <thead>
                <tr>
                  <th scope="col">Session</th>
                  {GRADE_ORDER.map((g) => (
                    <th key={g} scope="col">{g}</th>
                  ))}
                  <th scope="col">You</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s, i) => (
                  <tr key={s.id}>
                    <th scope="row">{s.series} <span className="yr">{s.year}</span></th>
                    {GRADE_ORDER.map((g) => {
                      const v = s.grades[g]
                      const cleared = v != null && weightedTotal >= v
                      return (
                        <td key={g} className={cleared ? 'is-cleared' : ''}>
                          {v ?? '\u00b7'}
                        </td>
                      )
                    })}
                    <td className={earned[i] === 'a*' ? 'is-earned' : ''}>
                      {earned[i].toUpperCase()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="footnote">
            This is what your current timed average would have earned in each
            past session. It isn't a prediction about the one you sit.
            {aStarLines.length > 1 && (
              <>
                {' '}The A* line has moved by{' '}
                {Math.max(...aStarLines) - Math.min(...aStarLines)}{' '}
                marks across these sessions. Anyone quoting you a single number
                is guessing.
              </>
            )}
          </p>
        </section>
      )}
    </div>
  )
}

function Stat({ label, value, sub }) {
  return (
    <div className="stat">
      <p className="stat__label">{label}</p>
      <p className="stat__value">{value ?? '\u2014'}</p>
      <p className="stat__sub">{sub}</p>
    </div>
  )
}

