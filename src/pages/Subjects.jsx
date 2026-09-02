import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchSyllabuses, fetchComponents } from '../lib/adapters'
import { getMyComponents, setMyComponents } from '../lib/queries'
import { componentDescription } from '../lib/combinations'

/**
 * Subject picker.
 *
 * A student sits specific papers, not whole syllabuses — someone doing
 * 9709 takes P1, P3 and one of P4/P5, never all of them. Auto-including
 * every component would fill their predictor with papers they'll never
 * sit, which is exactly the kind of noise Threshold exists to remove.
 */
export default function Subjects({ user }) {
  const [syllabuses, setSyllabuses] = useState([])
  const [syllabus, setSyllabus] = useState('')
  const [components, setComponents] = useState([])

  // Selected component ids, as strings, across every subject.
  const [picked, setPicked] = useState(() => new Set())

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)

  const navigate = useNavigate()

  // Existing selection, so revisiting the page doesn't wipe it.
  useEffect(() => {
    let live = true
    Promise.all([fetchSyllabuses(), getMyComponents()])
      .then(([syl, mine]) => {
        if (!live) return
        setSyllabuses(syl)
        setPicked(new Set((mine ?? []).map((c) => String(c.id))))
      })
      .catch((e) => live && setError(e.message))
      .finally(() => live && setLoading(false))
    return () => { live = false }
  }, [])

  useEffect(() => {
    if (!syllabus) return setComponents([])
    fetchComponents(syllabus)
      .then(setComponents)
      .catch((e) => setError(e.message))
  }, [syllabus])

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
      setError('You need to be signed in to save subjects.')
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
          Choose a subject, then tick only the papers you actually take.
          You can come back and change these any time.
        </p>
      </header>

      <div className="controls">
        <label className="field">
          <span>Subject</span>
          <select value={syllabus} onChange={(e) => setSyllabus(e.target.value)}>
            <option value="">Choose a subject</option>
            {syllabuses.map((s) => (
              <option key={s.code} value={s.code}>
                {s.code} {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="notice notice--error">{error}</p>}

      {!syllabus && (
        <p className="notice">
          Pick a subject above to see its papers.
        </p>
      )}

      {syllabus && components.length === 0 && (
        <p className="notice">
          Threshold hasn't loaded this subject's papers yet — only a few
          syllabuses are in so far. Pick another subject above for now.
        </p>
      )}

      {components.length > 0 && (
        <ul className="picker">
          {components.map((c) => {
            const on = picked.has(String(c.id))
            return (
              <li key={c.id}>
                <label className={`picker__row ${on ? 'is-on' : ''}`}>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => toggle(c.id)}
                  />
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

      {saved && (
        <div className="picker__next">
          <p className="picker__next-note">
            Paper list saved. Next, log a mark to get a forecast.
          </p>
          <button className="btn" onClick={() => navigate('/predictor')}>
            Go to my marks &rarr;
          </button>
        </div>
      )}
    </div>
  )
}
