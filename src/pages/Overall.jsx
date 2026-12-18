import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  getMyComponents,
  getMyTimedMeans,
  getMyTargets,
  setMyTarget,
  syllabusForecast,
  getSyllabusCombinations,
} from '../lib/queries'
import { checkSelection } from '../lib/combinations'
import { readTargets, writeTarget } from '../lib/targets'
import { GRADE_ORDER, summariseTarget } from '../lib/targetGrade'
import { friendlyError } from '../lib/errors'
import { markOutOf, weightingFactor, MAX_MARK_MISSING } from '../lib/marks'

/**
 * Syllabus-level view.
 *
 * A* is awarded on the WEIGHTED total across every paper, so this is
 * the only place it can honestly appear. Each paper's mean raw mark is
 * scaled by its own weighting (only Paper 3 is ever scaled down) and
 * summed, then checked against every past session's line.
 *
 * A per-subject target grade sits alongside: how far the total is from
 * that grade's line, or — while papers are still unsat — the mark
 * needed on each of them to get there. See lib/targetGrade.js.
 */
export default function Overall({ user }) {
  const [mine, setMine] = useState([])
  const [timedMeans, setTimedMeans] = useState({})
  const [syllabus, setSyllabus] = useState('')
  const [rows, setRows] = useState([])
  const [available, setAvailable] = useState([])
  const [targets, setTargets] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    // The total has to reflect exam-condition marks only, so the mean comes
    // from my_component_summary.timed_mean_mark, not mean_mark, which
    // blends untimed practice in (C6).
    Promise.all([getMyComponents(), getMyTimedMeans(), getMyTargets().catch((e) => {
        console.warn('[threshold] could not load saved targets, using this device only', e)
        return {}
      })])
      .then(([cs, att, tg]) => {
        setMine(cs ?? [])
        setTimedMeans(att ?? {})
        // DB targets win; a target set on this device before the row
        // synced is the fallback.
        setTargets({ ...readTargets(), ...tg })
        const codes = [...new Set((cs ?? []).map((c) => c.syllabus_code))]
        if (codes.length > 0) setSyllabus(codes[0])
      })
      .catch((e) => setError(friendlyError(e, "Couldn't load your grade. Try again.")))
      .finally(() => setLoading(false))
  }, [])

  const syllabuses = useMemo(
    () => [...new Set(mine.map((c) => c.syllabus_code))],
    [mine],
  )

  const target = targets[syllabus] || ''

  function changeTarget(grade) {
    const g = grade || ''
    setTargets((prev) => ({ ...prev, [syllabus]: g }))
    writeTarget(syllabus, g)
    if (user?.id) {
      setMyTarget(user.id, syllabus, g).catch((e) => setError(friendlyError(e, "Couldn't save your target. Try again.")))
    }
  }

  // Papers the student sits for the chosen syllabus, with their means.
  // `mean` here is the view's timed_mean_mark — the average of TIMED
  // attempts only. An untimed practice run is not an exam-condition mark
  // and can't feed the total (C6). null = no timed attempts yet, which
  // makes the paper incomplete.
  const papers = useMemo(() => {
    return mine
      .filter((c) => c.syllabus_code === syllabus)
      .map((c) => {
        const m = timedMeans[c.id]
        const mean = Number.isFinite(m) ? m : null
        // null when either maximum is unknown: guessing 1:1 would put a
        // raw mark on the weighted scale and corrupt the total. Such a
        // paper is left out of the total instead (see `unweighted`).
        const weighting = weightingFactor(c.max_raw_mark, c.max_weighted_mark)
        return {
          ...c,
          mean,
          weighting,
          weighted: mean == null || weighting == null ? null : mean * weighting,
        }
      })
      .sort((a, b) => a.component_code.localeCompare(b.component_code))
  }, [mine, timedMeans, syllabus])

  const complete = papers.length > 0 && papers.every((p) => p.mean != null)
  const noMark = papers.filter((p) => p.mean == null)
  // Papers with a timed mark but no known maximum: left out of the total.
  const unweighted = papers.filter((p) => p.mean != null && p.weighted == null)
  const securedWeighted = papers.reduce((a, p) => a + (p.weighted ?? 0), 0)
  const weightedTotal =
    complete && Number.isFinite(securedWeighted) && papers.some((p) => p.weighted != null)
      ? Math.round(securedWeighted)
      : null
  // A total only exists when every paper is logged AND it is a real number.
  const hasTotal = weightedTotal != null

  useEffect(() => {
    if (!syllabus) return
    getSyllabusCombinations(syllabus).then(setAvailable).catch((e) => {
      console.warn('[threshold] could not load published combinations', e)
      setAvailable([])
    })
  }, [syllabus])

  // The published lines don't depend on the student's marks, so the
  // forecast is fetched as soon as the paper set is known — the target
  // section needs it before every paper is logged.
  const paperCodesKey = papers.map((p) => p.component_code).join(',')
  useEffect(() => {
    if (!syllabus || papers.length === 0) { setRows([]); return }
    const codes = papers.map((p) => String(p.component_code))
    syllabusForecast(syllabus, codes, Math.round(securedWeighted))
      .then(setRows)
      .catch((e) => setError(friendlyError(e, "Couldn't load your forecast. Try again.")))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syllabus, paperCodesKey])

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
    if (!hasTotal) return 'u'
    for (const g of GRADE_ORDER) {
      if (s.grades[g] != null && weightedTotal >= s.grades[g]) return g
    }
    return 'u'
  })
  const aStarCount = earned.filter((g) => g === 'a*').length
  const aOrBetter = earned.filter((g) => g === 'a*' || g === 'a').length

  const aStarLines = sessions.map((s) => s.grades['a*']).filter((v) => v != null)

  const targetView = useMemo(
    () => summariseTarget(papers, sessions, target),
    [papers, sessions, target],
  )

  if (loading) return <div className="page"><p className="notice">Loading&hellip;</p></div>

  if (syllabuses.length === 0) {
    return (
      <div className="page">
        <header className="masthead">
          <p className="eyebrow">My grade</p>
          <h1>Pick your subjects first</h1>
          <p className="lede">
            Your grade depends on every paper together, so Threshold needs
            to know which ones you sit.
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
        <h1>Where your grade actually sits</h1>
        <p className="lede">
          Your grade comes off the weighted total across the whole subject,
          never off one paper. Set a target and Threshold shows you the gap.
        </p>
      </header>

      <div className="controls">
        <label className="field">
          <span>Subject</span>
          <select value={syllabus} onChange={(e) => setSyllabus(e.target.value)}>
            {syllabuses.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Target grade</span>
          <select value={target} onChange={(e) => changeTarget(e.target.value)}>
            <option value="">No target</option>
            {[...GRADE_ORDER].reverse().map((g) => (
              <option key={g} value={g}>{g.toUpperCase()}</option>
            ))}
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
                      ? 'no timed attempts yet'
                      : markOutOf(Math.round(p.mean * 10) / 10, p.max_raw_mark)}
                  </td>
                  <td>
                    {p.weighting == null
                      ? MAX_MARK_MISSING
                      : p.weighting === 1
                        ? '1:1'
                        : `${p.max_raw_mark}→${p.max_weighted_mark}`}
                  </td>
                  <td>{p.weighted == null ? '·' : Math.round(p.weighted)}</td>
                </tr>
              ))}
              {hasTotal && (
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

      {/* ---- target grade ---- */}
      {targetView.stage !== 'none' && (
        <TargetSection view={targetView} maxWeighted={maxWeighted} />
      )}

      {complete && unweighted.length > 0 && (
        <p className="notice">
          Paper{unweighted.length === 1 ? '' : 's'}{' '}
          {unweighted.map((p) => p.component_code).join(', ')}{' '}
          {unweighted.length === 1 ? 'is' : 'are'} left out of the total:{' '}
          {MAX_MARK_MISSING}, so there is no way to weight{' '}
          {unweighted.length === 1 ? 'it' : 'them'} yet.
        </p>
      )}

      {!complete && noMark.length > 0 && (
        <p className="notice">
          Paper{noMark.length === 1 ? '' : 's'}{' '}
          {noMark.map((p) => p.component_code).join(', ')}{' '}
          {noMark.length === 1 ? 'needs' : 'need'} a timed mark. Your grade is
          the weighted total across every paper, and only exam-condition marks
          count towards it, so there's nothing to check until they all have
          one.{' '}
          <Link className="linkish linkish--inline" to="/predictor">Log a mark</Link>
        </p>
      )}

      {/* ---- what it would have earned ---- */}
      {hasTotal && rows.length === 0 && available.length === 0 && (
        <p className="notice">
          No grade thresholds are published for {syllabus} yet, so there is
          nothing to check your total against. That is normal for a new
          syllabus, and your papers above are still tracked.
        </p>
      )}

      {hasTotal && rows.length === 0 && available.length > 0 && (
        <>
          <div className="warn">
            <p>
              No published session matches this exact set of papers
              ({papers.map((p) => p.component_code).join(', ')}), so there is
              no line to check against.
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
            decides it.
          </p>
        </>
      )}

      {hasTotal && sessions.length > 0 && (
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
                value={`${Math.min(...aStarLines)}–${Math.max(...aStarLines)}`}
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
                    <th key={g} scope="col" className={g === target ? 'is-target-col' : ''}>{g}</th>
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
                      const cls = [
                        cleared ? 'is-cleared' : '',
                        g === target ? 'is-target-col' : '',
                      ].filter(Boolean).join(' ')
                      return (
                        <td key={g} className={cls}>
                          {v ?? '·'}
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

function TargetSection({ view, maxWeighted }) {
  const G = view.grade.toUpperCase()

  return (
    <section>
      <h2 className="section-title">
        Your target &mdash; {G}
        <span className="section-note">
          {view.stage === 'progress'
            ? 'all papers logged'
            : `${view.remaining.length} paper${view.remaining.length === 1 ? '' : 's'} still to sit`}
        </span>
      </h2>

      {view.stage === 'progress' && (
        <>
          <div className="stats">
            <Stat label="Your total" value={view.total} sub={maxWeighted ? `out of ${maxWeighted}` : ''} inkValue />
            <Stat label={`${G} needs`} value={`~${view.line.typical}`} sub={`avg of the last ${view.line.recent} · ${view.line.min}–${view.line.max} all-time`} inkValue />
            <Stat
              label="Gap"
              value={view.gap >= 0 ? `+${view.gap}` : view.gap}
              sub={view.gap >= 0 ? 'clear of the typical line' : 'short of the typical line'}
            />
            <Stat label={`${G} cleared`} value={`${view.cleared}/${view.sessionsN}`} sub="of the sessions on record" />
          </div>
          <p className="footnote">
            {view.gap >= 0
              ? `Your ${view.total} clears the typical ${G} line by ${view.gap}, `
              : `Your ${view.total} is ${-view.gap} short of the typical ${G} line, `}
            but the toughest {G} on record is {view.line.max}
            {view.total <= view.line.max
              ? ` — ${view.line.max - view.total} above you.`
              : `, below your total.`}{' '}
            It would have made {G} in {view.cleared} of the {view.sessionsN} sessions on record.
          </p>
        </>
      )}

      {view.stage === 'unreachable' && (
        <>
          <div className="warn">
            <p>
              <strong>{G} is out of reach from here.</strong> {G} needs about{' '}
              {view.line.typical}. You have {view.secured} in hand, and even 100% on{' '}
              {joinPapers(view.remaining)} tops out at {view.ceiling} &mdash; {view.short}{' '}
              short.
            </p>
            {view.best ? (
              <p>
                <strong>{view.best.grade.toUpperCase()} is still on</strong> &mdash; it needs
                ~{view.best.typical}, so {view.best.need} more:{' '}
                {view.best.pct}% on each of {joinPapers(view.remaining)}.
              </p>
            ) : (
              <p>Nothing above U is reachable from the marks in hand.</p>
            )}
          </div>
          <p className="footnote">
            &ldquo;Out of reach&rdquo; is the arithmetic, not the exam &mdash; a kinder {G} line
            (lowest on record: {view.line.min}) could still be reachable. Threshold uses the
            recent average so the number isn&rsquo;t an underestimate.
          </p>
        </>
      )}

      {view.stage === 'required' && (
        <>
          <div className="stats">
            <Stat label="In hand" value={view.secured} sub="weighted, from your logged papers" inkValue />
            <Stat label={`${G} needs`} value={`~${view.line.typical}`} sub={`avg of the last ${view.line.recent} · ${view.line.min}–${view.line.max} all-time`} inkValue />
            <Stat
              label="Still needed"
              value={view.alreadyDone ? '0' : view.need}
              sub={view.alreadyDone ? 'you already have enough' : 'weighted marks, from the rest'}
            />
            <Stat label="On each" value={`${view.pct}%`} sub="even split across the rest" />
          </div>

          {view.alreadyDone ? (
            <p className="footnote">
              You&rsquo;ve already banked enough weighted marks for {G} &mdash; {view.secured}{' '}
              in hand against a typical line of {view.line.typical}. Anything on{' '}
              {joinPapers(view.remaining)} is headroom.
            </p>
          ) : (
            <>
              <div className="table-wrap">
                <table className="thresholds">
                  <thead>
                    <tr>
                      <th scope="col">Paper still to sit</th>
                      <th scope="col">Out of</th>
                      <th scope="col">Need</th>
                      <th scope="col">= that&rsquo;s</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.perPaper.map((p) => (
                      <tr key={p.id}>
                        <th scope="row">
                          {p.component_code}
                          {p.name ? <span className="dim"> {p.name}</span> : null}
                        </th>
                        <td>{p.max_raw_mark}</td>
                        <td>{p.needRaw}</td>
                        <td>{p.needPct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="footnote">
                Even split: the same percentage on every paper you&rsquo;ve not sat
                yet. The {G} line has moved between {view.line.min} and {view.line.max}{' '}
                across the sessions on record &mdash; hit these and you&rsquo;d have
                cleared {G} in {view.cleared} of {view.sessionsN}.
              </p>
            </>
          )}
        </>
      )}
    </section>
  )
}

function joinPapers(papers) {
  const codes = papers.map((p) => p.component_code)
  if (codes.length === 1) return `Paper ${codes[0]}`
  return `Papers ${codes.slice(0, -1).join(', ')} and ${codes[codes.length - 1]}`
}

function Stat({ label, value, sub, inkValue }) {
  return (
    <div className="stat">
      <p className="stat__label">{label}</p>
      <p className={`stat__value ${inkValue ? 'stat__value--ink' : ''}`}>{value ?? '—'}</p>
      <p className="stat__sub">{sub}</p>
    </div>
  )
}
