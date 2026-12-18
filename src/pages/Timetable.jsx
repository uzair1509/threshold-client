import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { downloadIcs } from '../lib/ics'
import { paperName } from '../lib/combinations'
import {
  getMyComponents,
  getTimetables,
  getExamDates,
  getMyZone,
  setMyZone,
} from '../lib/queries'
import { friendlyError } from '../lib/errors'

const ZONES = ['1', '2', '3', '4', '5', '6', 'UK']
const NO_EXAMS = []
const SITTING_LABEL = { am: 'Morning', pm: 'Afternoon', ev: 'Evening' }

/**
 * Exam timetable.
 *
 * Cambridge schedules mutually exclusive options in the same slot on
 * purpose — 9709 papers 42, 52 and 62 all sit on one afternoon because
 * a candidate takes exactly one of them. So a clash is only real when it
 * involves papers the student has actually said they sit, which is why
 * this page filters to their selection before looking for collisions.
 */
export default function Timetable({ user }) {
  const [mine, setMine] = useState([])
  const [tables, setTables] = useState([])
  const [zone, setZone] = useState('')
  const [pickedTimetableId, setTimetableId] = useState('')
  const [loadedExams, setExams] = useState(NO_EXAMS)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    Promise.all([getMyComponents(), getTimetables(), getMyZone()])
      .then(([cs, tts, z]) => {
        setMine(cs ?? [])
        setTables(tts ?? [])
        if (z) setZone(z)
      })
      .catch((e) => setError(friendlyError(e, "Couldn't load your exam dates. Try again.")))
      .finally(() => setLoading(false))
  }, [])

  // Sessions available for the chosen zone, newest first — so the
  // default selection below (sessions[0]) is the latest series with dates,
  // not the oldest one on record. Within a year, series run
  // F/M < M/J < O/N chronologically, so a descending localeCompare puts
  // the latest first. A timetable with no dated exams is hidden: it would
  // only offer (or default to) an empty page.
  const sessions = useMemo(() => {
    return tables
      .filter((t) => t.zone === zone && t.dateCount > 0)
      .sort((a, b) => b.year - a.year || b.series.localeCompare(a.series))
  }, [tables, zone])

  // Same zone, but every timetable row — to tell "no dates published yet"
  // apart from "pick a zone".
  const zoneHasTimetables = useMemo(
    () => tables.some((t) => t.zone === zone),
    [tables, zone],
  )

  // The chosen series if it is still on offer for this zone, otherwise the
  // newest one with dates (sessions[0]), otherwise none. Derived rather
  // than synced in an effect, so changing zone can never leave a stale or
  // empty timetable selected for a render.
  const timetableId = sessions.some((s) => String(s.id) === pickedTimetableId)
    ? pickedTimetableId
    : sessions.length > 0 ? String(sessions[0].id) : ''

  useEffect(() => {
    if (!timetableId) return undefined
    let live = true
    getExamDates(Number(timetableId)).then((d) => live && setExams(d)).catch((e) => live && setError(friendlyError(e, "Couldn't load your exam dates. Try again.")))
    return () => { live = false }
  }, [timetableId])

  async function chooseZone(z) {
    setZone(z)
    setSaving(true)
    try {
      await setMyZone(z)
    } catch (e) {
      setError(friendlyError(e, "Couldn't save your zone. Try again."))
    } finally {
      setSaving(false)
    }
  }

  // No timetable chosen means nothing to show, whatever was loaded last.

  const current = sessions.find((s) => String(s.id) === String(timetableId))

  const mineIds = useMemo(
    () => new Set(mine.map((c) => String(c.id))),
    [mine],
  )

  // Only the student's own papers.
  const yours = useMemo(
    () => (timetableId ? loadedExams : NO_EXAMS).filter((e) => mineIds.has(String(e.componentId))),
    [timetableId, loadedExams, mineIds],
  )

  function exportCalendar() {
    setError(null)
    try {
      downloadIcs(yours, { zone, series: current?.series, year: current?.year })
    } catch (e) {
      // downloadIcs throws messages written for students, so show it as is.
      console.warn('[threshold] calendar export failed', e)
      setError(e?.message || "Couldn't create the calendar file. Try again.")
    }
  }

  // Papers the student sits that this timetable has no date for. Usually
  // a variant their zone doesn't run — silently showing four of five
  // exams is how someone misses one.
  const missing = useMemo(() => {
    if (!timetableId || loadedExams.length === 0) return []
    const dated = new Set(yours.map((e) => String(e.componentId)))
    return mine.filter((c) => !dated.has(String(c.id)))
  }, [mine, yours, timetableId, loadedExams.length])

  // Group by day so doubles are visible.
  const days = useMemo(() => {
    const map = new Map()
    for (const e of yours) {
      if (!map.has(e.date)) map.set(e.date, [])
      map.get(e.date).push(e)
    }
    return [...map.entries()]
      .map(([date, list]) => ({
        date,
        exams: list.sort((a, b) => String(a.sitting ?? '').localeCompare(String(b.sitting ?? ''))),
        // Two papers in DIFFERENT sittings on one day is a double.
        // Two in the SAME sitting means the student picked options that
        // can't both be sat, which the paper picker should have caught.
        sittings: new Set(list.map((e) => e.sitting)).size,
        sameSlot: list.length > new Set(list.map((e) => e.sitting)).size,
      }))
      .sort((a, b) => a.date.localeCompare(b.date))
  }, [yours])

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const upcoming = days.filter((d) => parseDate(d.date) >= today)
  const first = upcoming[0]
  const daysTo = first ? Math.ceil((parseDate(first.date) - today) / 86400000) : null

  const doubles = days.filter((d) => d.exams.length > 1 && !d.sameSlot)
  const conflicts = days.filter((d) => d.sameSlot)

  // Tightest gap between consecutive exam days.
  const tightest = useMemo(() => {
    if (days.length < 2) return null
    let min = Infinity
    for (let i = 1; i < days.length; i++) {
      const gap = Math.round(
        (parseDate(days[i].date) - parseDate(days[i - 1].date)) / 86400000,
      )
      if (gap > 0 && gap < min) min = gap
    }
    return min === Infinity ? null : min
  }, [days])

  const span = days.length > 1
    ? Math.round(
        (parseDate(days[days.length - 1].date) - parseDate(days[0].date)) / 86400000,
      ) + 1
    : days.length

  if (loading) return <div className="page"><p className="notice">Loading&hellip;</p></div>

  if (mine.length === 0) {
    return (
      <div className="page">
        <header className="masthead">
          <p className="eyebrow">Exam dates</p>
          <h1>Tell us what you sit</h1>
          <p className="lede">
            Threshold pulls your exams out of Cambridge&rsquo;s 40-page
            timetable so you only see the four dates that matter.
          </p>
        </header>
        <Link className="btn btn--auto" to="/subjects">Pick my subjects</Link>
      </div>
    )
  }

  return (
    <div className="page">
      <header className="masthead">
        <p className="eyebrow">Exam dates</p>
        <h1>{daysTo != null ? `${daysTo} days` : 'Your exams'}</h1>
        <p className="lede">
          {daysTo != null
            ? `Until your first paper. Everything below is your zone's real timetable, not the whole 40 pages.`
            : `Your papers, in the order you sit them.`}
        </p>
      </header>

      {!zone && (
        <div className="warn">
          <p>
            Choose your zone below first. Cambridge sits the same paper on
            different days in different zones — Zone 4 is Pakistan and India
            — so every date here depends on it.
          </p>
        </div>
      )}

      <div className="controls">
        <label className="field">
          <span>Zone</span>
          <select value={zone} onChange={(e) => chooseZone(e.target.value)}>
            <option value="">Choose your zone</option>
            {ZONES.map((z) => (
              <option key={z} value={z}>
                {z === 'UK' ? 'United Kingdom' : `Zone ${z}`}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Series</span>
          <select
            value={timetableId}
            onChange={(e) => setTimetableId(e.target.value)}
            disabled={!zone}
          >
            {sessions.length === 0 && (
              <option value="">{zone ? 'No dates yet' : 'Pick a zone first'}</option>
            )}
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>{s.series} {s.year}</option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="notice notice--error">{error}</p>}
      {saving && <p className="notice">Saving your zone&hellip;</p>}

      {missing.length > 0 && (
        <div className="warn">
          <p>
            {missing.length === 1 ? 'One of your papers is' : `${missing.length} of your papers are`}{' '}
            not in this series&rsquo; timetable for zone {zone}:{' '}
            <b>{missing.map((c) => `${c.syllabus_code}/${c.component_code}`).join(', ')}</b>.
            Usually that means the variant belongs to another zone. Check{' '}
            <Link className="linkish linkish--inline" to="/subjects">your subjects</Link>{' '}
            against the variant your centre runs.
          </p>
        </div>
      )}

      {zone && sessions.length === 0 && (
        <p className="notice">
          {zoneHasTimetables
            ? `No exam dates are loaded for zone ${zone} yet. Check back once Cambridge publishes the timetable.`
            : `We don't have a timetable for zone ${zone} yet.`}
        </p>
      )}

      {zone && sessions.length > 0 && timetableId && loadedExams.length > 0 && yours.length === 0 && (
        <p className="notice">
          None of your papers are in this series. Try the other one.
        </p>
      )}

      {/* ---- the warnings that make this worth building ---- */}
      {conflicts.length > 0 && (
        <div className="warn">
          {conflicts.map((d) => (
            <p key={d.date}>
              <b>{longDate(d.date)}</b> has {d.exams.length} of your papers in
              the same sitting: {d.exams.map((e) => `${e.syllabusCode}/${e.componentCode}`).join(', ')}.
              Cambridge only does that for papers you choose between, so
              check <Link className="linkish linkish--inline" to="/subjects">your selection</Link>.
            </p>
          ))}
        </div>
      )}

      {doubles.length > 0 && (
        <div className="warn">
          {doubles.map((d) => (
            <p key={d.date}>
              <b>{longDate(d.date)} is a double.</b>{' '}
              {d.exams.map((e) => `${paperName(e.componentCode, e.name) || `${e.syllabusCode}/${e.componentCode}`} (${(SITTING_LABEL[e.sitting] ?? e.sitting ?? 'exam').toLowerCase()})`).join(', then ')}.
              Revise one of them early.
            </p>
          ))}
        </div>
      )}

      {yours.length > 0 && (
        <>
          <div className="stats">
            <Stat label="Papers" value={yours.length} sub="this series" />
            <Stat label="Exam days" value={days.length} sub={`across ${span} days`} />
            <Stat label="Doubles" value={doubles.length} sub="two in one day" />
            <Stat
              label="Tightest gap"
              value={tightest == null ? '—' : `${tightest}d`}
              sub="between exam days"
            />
          </div>

          <h2 className="section-title">
            Your papers
            <span className="section-note">zone {zone}</span>
          </h2>

          <div className="picker__actions">
            <p className="picker__count">
              Adds every paper to your phone, with an alarm the night before.
            </p>
            <button
              className="btn btn--auto"
              onClick={exportCalendar}
            >
              Add to my calendar
            </button>
          </div>

          <ul className="exams">
            {days.map((d) => {
              const away = Math.ceil((parseDate(d.date) - today) / 86400000)
              const past = away < 0
              return (
                <li key={d.date} className={`day ${past ? 'is-past' : ''}`}>
                  <div className="day__when">
                    <span className="day__date">{shortDate(d.date)}</span>
                    <span className="day__away">
                      {past ? 'done' : away === 0 ? 'today' : `${away}d`}
                    </span>
                  </div>

                  <div className="day__exams">
                    {d.exams.map((e) => (
                      <div key={e.componentId} className="slot">
                        <span className="slot__code">
                          {e.syllabusCode}/{e.componentCode}
                        </span>
                        <span className="slot__name">{paperName(e.componentCode, e.name)}</span>
                        <span className="slot__when">
                          {SITTING_LABEL[e.sitting] ?? e.sitting}
                          {e.durationMin ? ` · ${fmtDuration(e.durationMin)}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </li>
              )
            })}
          </ul>

          <p className="footnote">
            Dates come from Cambridge&rsquo;s published timetable for zone{' '}
            {zone}. They revise it occasionally, so check the official PDF
            before you plan anything you can&rsquo;t undo.
          </p>
        </>
      )}
    </div>
  )
}

function Stat({ label, value, sub }) {
  return (
    <div className="stat">
      <p className="stat__label">{label}</p>
      <p className="stat__value">{value}</p>
      <p className="stat__sub">{sub}</p>
    </div>
  )
}

/**
 * Parse a "YYYY-MM-DD" exam date as LOCAL midnight. `new Date("2026-06-04")`
 * parses as UTC, which lands on the previous day for anyone west of UTC and
 * throws the "N days to go" countdown and the done/upcoming split off by one.
 */
function parseDate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

function shortDate(iso) {
  return parseDate(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

function longDate(iso) {
  return parseDate(iso).toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long',
  })
}

function fmtDuration(min) {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (h && m) return `${h}h ${m}m`
  if (h) return `${h}h`
  return `${m}m`
}
