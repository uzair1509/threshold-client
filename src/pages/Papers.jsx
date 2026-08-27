import { useEffect, useMemo, useState } from 'react'
import { fetchSyllabuses, fetchComponents } from '../lib/adapters'
import { getPaperLinksForSyllabus, getGradeAMarks, getSessions } from '../lib/queries'

const KIND_LABEL = { qp: 'Paper', ms: 'Mark scheme', er: 'Report' }
const KIND_ORDER = ['qp', 'ms', 'er']

/**
 * Papers browser.
 *
 * Every session is listed, whether or not Cambridge has published
 * documents for it. Hiding empty sessions would make the library look
 * complete when it isn't — a student searching for June 2023 should see
 * that it exists and isn't available, not that it never happened.
 */
export default function Papers() {
  const [syllabuses, setSyllabuses] = useState([])
  const [syllabus, setSyllabus] = useState('')
  const [components, setComponents] = useState([])
  const [sessions, setSessions] = useState([])
  const [links, setLinks] = useState([])
  const [gradeA, setGradeA] = useState({})
  const [paperFilter, setPaperFilter] = useState('')
  const [onlyWithDocs, setOnlyWithDocs] = useState(false)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    Promise.all([fetchSyllabuses(), getSessions()])
      .then(([syl, ss]) => {
        setSyllabuses(syl)
        setSessions(ss ?? [])
        if (syl.length > 0) setSyllabus(syl[0].code)
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!syllabus) return
    setError(null)
    setPaperFilter('')
    Promise.all([
      fetchComponents(syllabus),
      getPaperLinksForSyllabus(syllabus),
      getGradeAMarks(syllabus),
    ])
      .then(([cs, ls, ga]) => {
        setComponents(cs ?? [])
        setLinks(ls ?? [])
        setGradeA(ga ?? {})
      })
      .catch((e) => setError(e.message))
  }, [syllabus])

  // One row per (component, session), newest session first.
  const rows = useMemo(() => {
    const byKey = {}
    for (const l of links) {
      const k = `${l.componentId}:${l.sessionId}`
      if (!byKey[k]) byKey[k] = {}
      byKey[k][l.kind] = l.url
    }

    const out = []
    for (const s of sessions) {
      for (const c of components) {
        if (paperFilter && String(c.paper_number) !== paperFilter) continue
        const k = `${c.id}:${s.id}`
        const docs = byKey[k] ?? {}
        out.push({
          key: k,
          component: c,
          session: s,
          docs,
          count: Object.keys(docs).length,
          gradeA: gradeA[k] ?? null,
        })
      }
    }
    return out.sort(
      (a, b) =>
        b.session.year - a.session.year ||
        seriesRank(b.session.series) - seriesRank(a.session.series) ||
        a.component.component_code.localeCompare(b.component.component_code),
    )
  }, [links, sessions, components, paperFilter, gradeA])

  const visible = onlyWithDocs ? rows.filter((r) => r.count > 0) : rows
  const withDocs = rows.filter((r) => r.count > 0).length

  const paperNumbers = useMemo(
    () => [...new Set(components.map((c) => String(c.paper_number)))].sort(),
    [components],
  )

  if (loading) return <div className="page"><p className="notice">Loading&hellip;</p></div>

  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Past papers</p>
        <h1>Paper, mark scheme, threshold</h1>
        <p className="lede">
          Everything for one sitting on one row, with the grade a boundary
          for that session next to it.
        </p>
      </header>

      <div className="controls">
        <label className="field">
          <span>Subject</span>
          <select value={syllabus} onChange={(e) => setSyllabus(e.target.value)}>
            {syllabuses.map((s) => (
              <option key={s.code} value={s.code}>{s.code} {s.name}</option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Paper</span>
          <select value={paperFilter} onChange={(e) => setPaperFilter(e.target.value)}>
            <option value="">Every paper</option>
            {paperNumbers.map((p) => (
              <option key={p} value={p}>Paper {p}</option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Show</span>
          <select
            value={onlyWithDocs ? 'docs' : 'all'}
            onChange={(e) => setOnlyWithDocs(e.target.value === 'docs')}
          >
            <option value="all">All sittings</option>
            <option value="docs">Only with documents</option>
          </select>
        </label>
      </div>

      {error && <p className="notice notice--error">{error}</p>}

      <div className="warn">
        <p>
          Cambridge publishes only a selection of past papers openly &mdash;
          {' '}{withDocs} of {rows.length} sittings here have documents. The
          rest exist but are only available to registered schools through
          the School Support Hub.
        </p>
      </div>

      <ul className="papers">
        {visible.map((r) => (
          <li key={r.key} className={`paper ${r.count === 0 ? 'is-empty' : ''}`}>
            <span className="paper__code">
              {r.component.syllabus_code}/{r.component.component_code}/
              {r.session.series}/{String(r.session.year).slice(-2)}
            </span>

            <span className="paper__desc">
              {r.component.name ?? `Paper ${r.component.component_code}`}
              {r.gradeA != null && (
                <em>
                  grade a at {r.gradeA}
                  {r.component.max_raw_mark ? `/${r.component.max_raw_mark}` : ''}
                </em>
              )}
            </span>

            <span className="paper__acts">
              {KIND_ORDER.map((k) =>
                r.docs[k] ? (
                  <a
                    key={k}
                    className={`mini ${k === 'ms' ? 'red' : ''}`}
                    href={r.docs[k]}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {KIND_LABEL[k]}
                  </a>
                ) : null,
              )}
              {r.count === 0 && <span className="mini mini--none">Not published</span>}
            </span>
          </li>
        ))}
      </ul>

      {visible.length === 0 && (
        <p className="notice">Nothing matches that filter.</p>
      )}

      <p className="footnote">
        Documents are hosted by Cambridge and open on their website.
        Threshold is not affiliated with Cambridge Assessment International
        Education.
      </p>
    </div>
  )
}

function seriesRank(s) {
  return { 'F/M': 0, 'M/J': 1, 'O/N': 2 }[s] ?? 0
}
