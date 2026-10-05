// Post-build SEO step: writes a real, crawlable HTML page per syllabus
// into dist/boundaries/<code>/index.html (grade numbers in the HTML, own
// <title> and meta description), plus dist/boundaries/index.html (hub),
// dist/sitemap.xml. React still takes over in the browser; the static
// markup inside #root is what Google reads first.
//
// Run automatically by `npm run build`. Needs VITE_SUPABASE_URL and
// VITE_SUPABASE_ANON_KEY (from .env locally, from Vercel env vars on deploy).

import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { paperLabel } from '../src/lib/combinations.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST = path.join(ROOT, 'dist')
const SITE = (process.env.SITE_URL || 'https://usethreshold.vercel.app').replace(/\/$/, '')

const SERIES_NAME = { 'F/M': 'Feb/March', 'M/J': 'May/June', 'O/N': 'Oct/Nov' }
const GRADE_ORDER = ['a*', 'a', 'b', 'c', 'd', 'e', 'f', 'g', '9', '8', '7', '6', '5', '4', '3', '2', '1']
const SERIES_RANK = { 'F/M': 0, 'M/J': 1, 'O/N': 2 }

export const esc = (s) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const sessionName = (s) => `${SERIES_NAME[s.series] ?? s.series} ${s.year}`
const gradeLabel = (g) => String(g).toUpperCase()

function sortSessions(sessions) {
  return [...sessions].sort(
    (a, b) => b.year - a.year || (SERIES_RANK[b.series] ?? 0) - (SERIES_RANK[a.series] ?? 0),
  )
}

function gradeColumns(component) {
  const present = new Set()
  for (const s of component.sessions) for (const g of Object.keys(s.grades)) present.add(g)
  return [...present].sort((a, b) => {
    const ia = GRADE_ORDER.indexOf(a.toLowerCase())
    const ib = GRADE_ORDER.indexOf(b.toLowerCase())
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
  })
}

/** Cambridge component codes sort naturally as strings (11, 12, 21, ...). */
const byCode = (a, b) => String(a.code).localeCompare(String(b.code), undefined, { numeric: true })

// ---------------------------------------------------------------
// Rendering (pure functions, no I/O)
// ---------------------------------------------------------------

export function syllabusMeta(syl) {
  const all = syl.components.flatMap((c) => c.sessions)
  const sorted = sortSessions(all)
  const newest = sorted[0]
  const oldest = sorted[sorted.length - 1]
  const title = `${syl.code} ${syl.title} Grade Thresholds - All Sessions | Threshold`
  const range = newest && oldest ? ` From ${sessionName(oldest)} to ${sessionName(newest)}.` : ''
  const description =
    `Past Cambridge ${syl.level ?? ''} ${syl.code} ${syl.title} grade thresholds (grade boundaries) ` +
    `for every paper and session.${range} Free, no ads, no signup.`
  return { title, description: description.replace(/\s+/g, ' ') }
}

export function renderSyllabusBody(syl, allSyllabuses) {
  const comps = [...syl.components].sort(byCode)
  const parts = []
  parts.push(`<div class="page">
<header class="masthead">
<p class="eyebrow">Cambridge International${syl.level ? ' · ' + esc(syl.level) : ''}</p>
<h1>${esc(syl.code)} ${esc(syl.title)} grade thresholds</h1>
<p class="lede">Every grade threshold (grade boundary) Cambridge has published for ${esc(syl.code)} ${esc(syl.title)}, for every paper and every session. Free, no ads, no signup.</p>
</header>`)

  for (const c of comps) {
    const cols = gradeColumns(c)
    const rows = sortSessions(c.sessions)
    parts.push(`<section>
<h2 class="section-title">${esc(syl.code)} ${esc(paperLabel(c.code))}${c.max ? ` <span class="section-note">out of ${esc(c.max)} marks</span>` : ''}</h2>
<div class="table-wrap"><table class="thresholds">
<thead><tr><th scope="col">Session</th>${cols.map((g) => `<th scope="col">${esc(gradeLabel(g))}</th>`).join('')}</tr></thead>
<tbody>
${rows
  .map(
    (s) =>
      `<tr><th scope="row">${esc(sessionName(s))}</th>${cols
        .map((g) => `<td>${s.grades[g] ?? '.'}</td>`)
        .join('')}</tr>`,
  )
  .join('\n')}
</tbody></table></div>
</section>`)
  }

  parts.push(`<p class="footnote">Cambridge publishes component thresholds as the minimum raw mark needed for each grade. Threshold is a free, non-profit project and is not affiliated with Cambridge.</p>`)

  const others = allSyllabuses.filter((s) => s.code !== syl.code)
  if (others.length) {
    parts.push(`<nav aria-label="Other subjects"><h2 class="section-title">Other subjects</h2><ul>
${others.map((s) => `<li><a href="/boundaries/${esc(s.code)}">${esc(s.code)} ${esc(s.title)}</a></li>`).join('\n')}
</ul></nav>`)
  }
  parts.push('</div>')
  return parts.join('\n')
}

export function renderHubBody(syllabuses) {
  const groups = new Map()
  for (const s of syllabuses) {
    const k = s.level || 'Other'
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(s)
  }
  return `<div class="page">
<header class="masthead">
<p class="eyebrow">Cambridge International</p>
<h1>Cambridge grade thresholds and boundaries</h1>
<p class="lede">Pick a subject to see every grade threshold Cambridge has published, for every session. Free, no ads, no signup.</p>
</header>
${[...groups.entries()]
  .map(
    ([level, list]) => `<section><h2 class="section-title">${esc(level)}</h2><ul>
${list.map((s) => `<li><a href="/boundaries/${esc(s.code)}">${esc(s.code)} ${esc(s.title)}</a></li>`).join('\n')}
</ul></section>`,
  )
  .join('\n')}
</div>`
}

export function renderSitemap(syllabuses, today) {
  const urls = ['/', '/boundaries', '/subjects', ...syllabuses.map((s) => `/boundaries/${s.code}`)]
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE}${u === '/' ? '' : esc(u)}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`
}

/** Put a page's title, description, canonical and static body into the built index.html. */
export function injectIntoTemplate(template, { title, description, urlPath, body }) {
  const head =
    `<meta name="description" content="${esc(description)}" />\n` +
    `<link rel="canonical" href="${SITE}${urlPath}" />\n` +
    `<meta property="og:title" content="${esc(title)}" />\n` +
    `<meta property="og:description" content="${esc(description)}" />\n` +
    `<meta property="og:type" content="website" />\n` +
    `<meta property="og:url" content="${SITE}${urlPath}" />\n`
  let html = template.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
  html = html.replace(/<meta name="description"[^>]*>\s*/g, '').replace(/<link rel="canonical"[^>]*>\s*/g, '')
  html = html.replace('</head>', `${head}</head>`)
  const marker = '<div id="root"></div>'
  if (!html.includes(marker)) throw new Error('prerender: <div id="root"></div> not found in dist/index.html')
  return html.replace(marker, `<div id="root">${body}</div>`)
}

// ---------------------------------------------------------------
// Data loading
// ---------------------------------------------------------------

function loadDotEnv() {
  const p = path.join(ROOT, '.env')
  if (!existsSync(p)) return
  for (const line of readFileSync(p, 'utf8').replace(/^﻿/, '').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
}

async function pool(items, size, fn) {
  const out = new Array(items.length)
  let i = 0
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++
        out[idx] = await fn(items[idx], idx)
      }
    }),
  )
  return out
}

async function loadSyllabuses() {
  loadDotEnv()
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('prerender: VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY missing')
  const { createClient } = await import('@supabase/supabase-js')
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

  const comps = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from('components')
      .select('id, component_code, max_raw_mark, syllabuses!inner ( code, title, level )')
      .order('id')
      .range(from, from + 999)
    if (error) throw error
    comps.push(...data)
    if (data.length < 1000) break
  }

  // One request per component: a component has at most ~100 rows
  // (sessions x grades), safely under PostgREST's 1000-row page.
  const withData = await pool(comps, 8, async (c) => {
    const { data, error } = await sb
      .from('component_thresholds')
      .select('grade, raw_mark, exam_sessions!inner ( id, series, year )')
      .eq('component_id', c.id)
      .limit(1000)
    if (error) throw error
    if (data.length >= 1000) console.warn(`prerender: component ${c.id} hit the 1000-row limit`)
    const bySession = new Map()
    for (const r of data) {
      const s = r.exam_sessions
      if (!bySession.has(s.id)) bySession.set(s.id, { series: s.series, year: s.year, grades: {} })
      bySession.get(s.id).grades[r.grade] = r.raw_mark
    }
    return { code: c.component_code, max: c.max_raw_mark, sessions: [...bySession.values()], syl: c.syllabuses }
  })

  const bySyl = new Map()
  for (const c of withData) {
    if (!c.syl || c.sessions.length === 0) continue
    if (!bySyl.has(c.syl.code)) bySyl.set(c.syl.code, { ...c.syl, components: [] })
    bySyl.get(c.syl.code).components.push({ code: c.code, max: c.max, sessions: c.sessions })
  }
  return [...bySyl.values()].sort((a, b) => a.code.localeCompare(b.code))
}

// ---------------------------------------------------------------
// Main
// ---------------------------------------------------------------

async function main() {
  const templatePath = path.join(DIST, 'index.html')
  if (!existsSync(templatePath)) throw new Error('prerender: dist/index.html not found. Run vite build first.')
  const template = await readFile(templatePath, 'utf8')

  const syllabuses = await loadSyllabuses()
  if (syllabuses.length === 0) throw new Error('prerender: no syllabuses with thresholds found, refusing to continue')

  for (const syl of syllabuses) {
    const meta = syllabusMeta(syl)
    const dir = path.join(DIST, 'boundaries', syl.code)
    await mkdir(dir, { recursive: true })
    await writeFile(
      path.join(dir, 'index.html'),
      injectIntoTemplate(template, { ...meta, urlPath: `/boundaries/${syl.code}`, body: renderSyllabusBody(syl, syllabuses) }),
    )
  }

  await mkdir(path.join(DIST, 'boundaries'), { recursive: true })
  await writeFile(
    path.join(DIST, 'boundaries', 'index.html'),
    injectIntoTemplate(template, {
      title: 'Cambridge Grade Thresholds and Boundaries - All Subjects | Threshold',
      description:
        'Past Cambridge A Level, IGCSE and O Level grade thresholds (grade boundaries) for every subject, paper and session. Free, no ads, no signup.',
      urlPath: '/boundaries',
      body: renderHubBody(syllabuses),
    }),
  )

  await writeFile(path.join(DIST, 'sitemap.xml'), renderSitemap(syllabuses, new Date().toISOString().slice(0, 10)))
  console.log(`prerender: wrote ${syllabuses.length} syllabus pages, hub page and sitemap.xml`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
