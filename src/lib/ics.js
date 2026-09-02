/**
 * Calendar export.
 *
 * .ics rather than PDF or CSV: a student who downloads a PDF has to
 * remember to open it. A calendar file puts the exams in the app they
 * already check every morning, with an alarm the night before.
 *
 * Written by hand because the format is a dozen lines and pulling in a
 * library for it would be heavier than the feature.
 */

import { paperName } from './combinations'

const SITTING_START = {
  am: [9, 0],
  pm: [13, 30],
  ev: [17, 0],
}

/** RFC 5545 wants CRLF, escaped commas/semicolons, and 75-octet lines. */
function esc(text) {
  return String(text)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n')
}

function fold(line) {
  if (line.length <= 75) return line
  const out = [line.slice(0, 75)]
  let rest = line.slice(75)
  while (rest.length > 74) {
    out.push(' ' + rest.slice(0, 74))
    rest = rest.slice(74)
  }
  if (rest) out.push(' ' + rest)
  return out.join('\r\n')
}

function stamp(d) {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

/**
 * Local time, not UTC. Cambridge publishes local sitting times and the
 * student sits the paper in their own timezone, so pinning these to UTC
 * would shift every exam for anyone outside London.
 */
function localStamp(isoDate, [h, m], addMinutes = 0) {
  const [y, mo, d] = isoDate.split('-').map(Number)
  const dt = new Date(y, mo - 1, d, h, m + addMinutes)
  const pad = (n) => String(n).padStart(2, '0')
  return (
    `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}` +
    `T${pad(dt.getHours())}${pad(dt.getMinutes())}00`
  )
}

/**
 * exams: [{ syllabusCode, componentCode, name, date, sitting, durationMin }]
 * meta:  { zone, series, year }
 */
export function buildIcs(exams, meta = {}) {
  const now = stamp(new Date())
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Threshold//Exam timetable//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(`Exams ${meta.series ?? ''} ${meta.year ?? ''}`.trim())}`,
  ]

  for (const e of exams) {
    const start = SITTING_START[e.sitting] ?? SITTING_START.am
    const code = `${e.syllabusCode}/${e.componentCode}`
    const uid = `${code}-${e.date}-${e.sitting}@threshold`
    const label = paperName(e.componentCode, e.name)

    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${now}`,
      `DTSTART:${localStamp(e.date, start)}`,
      `DTEND:${localStamp(e.date, start, e.durationMin ?? 90)}`,
      `SUMMARY:${esc(`${code}${label ? ` — ${label}` : ''}`)}`,
      `DESCRIPTION:${esc(
        [
          label,
          `Paper ${e.componentCode}`,
          e.durationMin ? `${e.durationMin} minutes` : '',
          meta.zone ? `Administrative zone ${meta.zone}` : '',
          'Times are approximate — your centre sets the exact start.',
        ].filter(Boolean).join('\n'),
      )}`,
      // The night before is when it's useful, not fifteen minutes prior.
      'BEGIN:VALARM',
      'TRIGGER:-PT15H',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(`${code} tomorrow`)}`,
      'END:VALARM',
      'END:VEVENT',
    )
  }

  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n')
}

export function downloadIcs(exams, meta = {}) {
  const blob = new Blob([buildIcs(exams, meta)], {
    type: 'text/calendar;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `threshold-exams-${meta.series?.replace('/', '') ?? ''}${meta.year ?? ''}-zone${meta.zone ?? ''}.ics`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
