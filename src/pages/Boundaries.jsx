import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  fetchSyllabuses,
  fetchComponents,
  fetchComponentThresholds,
  GRADES,
} from '../lib/adapters'
import ThresholdLadder from '../components/ThresholdLadder'
import { componentDescription } from '../lib/combinations'
import { friendlyError } from '../lib/errors'

export default function Boundaries() {
  const [syllabuses, setSyllabuses] = useState([])
  const [components, setComponents] = useState([])
  const [sessions, setSessions] = useState([])

  const { code: urlCode } = useParams()
  const navigate = useNavigate()
  const [syllabus, setSyllabus] = useState(urlCode ?? '')
  const [componentId, setComponentId] = useState('')
  const [mark, setMark] = useState('')

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetchSyllabuses().then(setSyllabuses).catch((e) => setError(friendlyError(e, "Couldn't load subjects. Try again.")))
  }, [])

  useEffect(() => {
    setComponentId('')
    setSessions([])
    if (!syllabus) return setComponents([])
    fetchComponents(syllabus).then(setComponents).catch((e) => setError(friendlyError(e, "Couldn't load papers. Try again.")))
  }, [syllabus])

  useEffect(() => {
    if (!componentId) return setSessions([])
    setLoading(true)
    setError(null)
    fetchComponentThresholds(componentId)
      .then(setSessions)
      .catch((e) => setError(friendlyError(e, "Couldn't load boundary history. Try again.")))
      .finally(() => setLoading(false))
  }, [componentId])

  const component = components.find((c) => String(c.id) === String(componentId))
  const maxMark = component?.max_raw_mark
  const markNum = mark === '' ? null : Number(mark)
  const latest = sessions[0]

  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Cambridge International</p>
        <h1>Grade boundaries</h1>
        <p className="lede">
          Every boundary Cambridge has published, for every session.
          No account, no ads, no fourteen tabs.
        </p>
      </header>

      <div className="controls">
        <label className="field">
          <span>Subject</span>
          <select value={syllabus} onChange={(e) => {
              setSyllabus(e.target.value)
              navigate(e.target.value ? `/boundaries/${e.target.value}` : '/boundaries', { replace: true })
            }}>
            <option value="">Choose a subject</option>
            {syllabuses.map((s) => (
              <option key={s.code} value={s.code}>
                {s.code} {s.name}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Paper</span>
          <select
            value={componentId}
            onChange={(e) => setComponentId(e.target.value)}
            disabled={!syllabus}
          >
            <option value="">
              {syllabus ? 'Choose a paper' : 'Pick a subject first'}
            </option>
            {components.map((c) => {
              const desc = componentDescription(c)
              return (
                <option key={c.id} value={c.id}>
                  Paper {c.component_code}
                  {desc ? ' - ' + desc : ''}
                </option>
              )
            })}
          </select>
        </label>

        <label className="field field--mark">
          <span>Your mark (optional)</span>
          <input
            type="number"
            inputMode="numeric"
            min="0"
            max={maxMark ?? undefined}
            value={mark}
            placeholder={maxMark ? 'out of ' + maxMark : '-'}
            onChange={(e) => setMark(e.target.value)}
            disabled={!componentId}
          />
        </label>
      </div>

      {error && (
        <p className="notice notice--error">
          Couldn&rsquo;t load thresholds: {error}. Reload to try again.
        </p>
      )}

      {!componentId && !error && (
        <p className="notice">
          Pick a subject and paper above. You'll get every grade boundary
          Cambridge has published for it — every session, no account needed.
        </p>
      )}

      {loading && <p className="notice">Getting the boundaries&hellip;</p>}

      {!loading && componentId && sessions.length === 0 && !error && (
        <p className="notice">
          No grade boundaries are published for this paper yet. Cambridge
          doesn&rsquo;t release them for every paper, and a brand-new
          syllabus has none until after its first exam series. Try another
          paper.
        </p>
      )}

      {latest && maxMark && (
        <section className="ladder-block">
          <h2 className="section-title">
            {latest.series} {latest.year}
            <span className="section-note">latest session</span>
          </h2>
          <ThresholdLadder
            grades={latest.grades}
            maxMark={maxMark}
            mark={markNum}
          />
          <p className="ladder-caption">
            Bands sized to the real marks, out of {maxMark}.
          </p>
        </section>
      )}

      {sessions.length > 0 && (
        <section>
          <h2 className="section-title">
            All sessions
            <span className="section-note">{sessions.length} sessions</span>
          </h2>

          <div className="table-wrap">
            <table className="thresholds">
              <thead>
                <tr>
                  <th scope="col">Session</th>
                  {GRADES.map((g) => (
                    <th key={g} scope="col">{g}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.key}>
                    <th scope="row">
                      {s.series} <span className="yr">{s.year}</span>
                    </th>
                    {GRADES.map((g) => {
                      const v = s.grades[g]
                      const hit =
                        Number.isFinite(markNum) && v != null && markNum >= v
                      const best =
                        hit &&
                        !GRADES.slice(0, GRADES.indexOf(g)).some(
                          (h) => s.grades[h] != null && markNum >= s.grades[h],
                        )
                      return (
                        <td
                          key={g}
                          className={best ? 'is-earned' : hit ? 'is-cleared' : ''}
                        >
                          {v ?? '.'}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="footnote">
            Cambridge publishes component thresholds for grades a&ndash;e only.
            A* is awarded on your weighted syllabus total, not on any
            single paper.
          </p>
        </section>
      )}
    </div>
  )
}

