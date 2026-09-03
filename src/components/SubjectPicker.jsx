import { useEffect, useMemo, useRef, useState } from 'react'
import { checkSelection, paperLabel } from '../lib/combinations'
import { CATEGORIES, categoryFor } from '../lib/subjectGroups'

/**
 * The step-1 subject picker, shared by onboarding (Welcome) and the
 * standalone My-subjects page. It owns the browse UI — search, category
 * groups, expand-to-tick — and the variant-clash warnings. The caller
 * owns the surrounding page and the save/next action bar.
 *
 * Props:
 *   syllabuses        [{ code, name, level }]
 *   componentsByCode  { [code]: Component[] }  — every paper for every syllabus
 *   picked            Set<string>              — chosen component ids, as strings
 *   onToggle(id)      flip one component in/out of `picked`
 */
export default function SubjectPicker({ syllabuses, componentsByCode, picked, onToggle }) {
  const [query, setQuery] = useState('')
  const [openCats, setOpenCats] = useState(() => new Set())
  const [openSyl, setOpenSyl] = useState(() => new Set())

  const q = query.trim().toLowerCase()

  const pickedIn = (code) =>
    (componentsByCode[code] ?? []).filter((c) => picked.has(String(c.id))).length

  // Groups, in the fixed category order, each sorted by subject name.
  // A syllabus with a missing title/code shouldn't crash the picker,
  // so every name/code read below is guarded with `?? ''`.
  const grouped = useMemo(() => {
    const buckets = Object.fromEntries(CATEGORIES.map((c) => [c, []]))
    for (const s of syllabuses) buckets[categoryFor(s.code ?? '')].push(s)
    for (const c of CATEGORIES) {
      buckets[c].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''))
    }
    return buckets
  }, [syllabuses])

  // Flat, name+code substring match while searching.
  const matches = useMemo(() => {
    if (!q) return []
    return syllabuses
      .filter((s) => (s.name ?? '').toLowerCase().includes(q) || (s.code ?? '').toLowerCase().includes(q))
      .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''))
  }, [syllabuses, q])

  // Variant clashes are per subject: 9709/11 with 9702/32 is fine,
  // 9709/11 with 9709/32 is not.
  const warnings = useMemo(() => {
    const out = []
    for (const s of syllabuses) {
      const codes = (componentsByCode[s.code] ?? [])
        .filter((c) => picked.has(String(c.id)))
        .map((c) => String(c.component_code))
      for (const msg of checkSelection(codes)) out.push(`${s.code}: ${msg}`)
    }
    return out
  }, [syllabuses, componentsByCode, picked])

  // Once the data has loaded, open any category the student already has
  // picks in — so returning to the page shows their selection, not a
  // wall of closed groups. Runs once.
  const seededRef = useRef(false)
  useEffect(() => {
    if (seededRef.current) return
    if (Object.keys(componentsByCode).length === 0) return
    seededRef.current = true
    if (picked.size === 0) return
    const cats = new Set()
    for (const s of syllabuses) {
      if ((componentsByCode[s.code] ?? []).some((c) => picked.has(String(c.id)))) {
        cats.add(categoryFor(s.code ?? ''))
      }
    }
    if (cats.size > 0) setOpenCats(cats)
  }, [componentsByCode, picked, syllabuses])

  const toggleCat = (cat) =>
    setOpenCats((prev) => {
      const next = new Set(prev)
      next.has(cat) ? next.delete(cat) : next.add(cat)
      return next
    })

  const toggleSyl = (code) =>
    setOpenSyl((prev) => {
      const next = new Set(prev)
      next.has(code) ? next.delete(code) : next.add(code)
      return next
    })

  return (
    <div className="picker-set">
      <div className="pick-search">
        <svg className="pick-search__mag" viewBox="0 0 20 20" fill="none"
          stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="5.5" />
          <line x1="13" y1="13" x2="18" y2="18" strokeLinecap="round" />
        </svg>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search subject or code"
          aria-label="Search subjects"
        />
        {query && (
          <button
            type="button"
            className="pick-search__clear"
            aria-label="Clear search"
            onClick={() => setQuery('')}
          >
            &times;
          </button>
        )}
      </div>

      {q ? (
        <>
          <p className="pick-results-note">
            {matches.length === 0
              ? `Nothing matches “${query.trim()}”`
              : `${matches.length} subject${matches.length === 1 ? '' : 's'} match “${query.trim()}”`}
          </p>
          <div className="pick-flat">
            {matches.map((s) => (
              <SubjectRow
                key={s.code}
                syl={s}
                comps={componentsByCode[s.code] ?? []}
                picked={picked}
                onToggle={onToggle}
                isOpen={openSyl.has(s.code)}
                onOpenToggle={() => toggleSyl(s.code)}
                query={q}
                showCategory
              />
            ))}
          </div>
        </>
      ) : (
        CATEGORIES.filter((cat) => grouped[cat].length > 0).map((cat) => {
          const items = grouped[cat]
          const n = items.reduce((sum, s) => sum + pickedIn(s.code), 0)
          const isOpen = openCats.has(cat)
          return (
            <div className="cat" key={cat}>
              <button
                type="button"
                className={`cat__head ${isOpen ? 'is-open' : ''}`}
                onClick={() => toggleCat(cat)}
              >
                <span className="cat__name">{cat}</span>
                <span className="cat__count">
                  {items.length} subject{items.length === 1 ? '' : 's'}
                </span>
                {n > 0 && <span className="cat__picked">{n} picked</span>}
                <span className="cat__chev">{isOpen ? '−' : '+'}</span>
              </button>
              {isOpen && (
                <div className="cat__body">
                  {items.map((s) => (
                    <SubjectRow
                      key={s.code}
                      syl={s}
                      comps={componentsByCode[s.code] ?? []}
                      picked={picked}
                      onToggle={onToggle}
                      isOpen={openSyl.has(s.code)}
                      onOpenToggle={() => toggleSyl(s.code)}
                    />
                  ))}
                </div>
              )}
            </div>
          )
        })
      )}

      {warnings.length > 0 && (
        <div className="warn">
          {warnings.map((w, i) => <p key={i}>{w}</p>)}
        </div>
      )}
    </div>
  )
}

function SubjectRow({ syl, comps, picked, onToggle, isOpen, onOpenToggle, query, showCategory }) {
  const n = comps.filter((c) => picked.has(String(c.id))).length
  return (
    <section className="subject">
      <button
        type="button"
        className={`subject__head ${isOpen ? 'is-open' : ''}`}
        onClick={onOpenToggle}
      >
        <span className="subject__label">
          <span className="subject__name">{mark(syl.name, query)}</span>
          <span className="subject__code">
            {mark(syl.code, query)} &middot; {syl.level ?? 'A Level'}
            {showCategory ? ` · ${categoryFor(syl.code ?? '')}` : ''}
          </span>
        </span>
        {n > 0 && <span className="subject__count">{n} picked</span>}
        <span className="subject__chev">{isOpen ? '−' : '+'}</span>
      </button>

      {isOpen && (
        <ul className="picker">
          {comps.map((c) => {
            const on = picked.has(String(c.id))
            return (
              <li key={c.id}>
                <label className={`picker__row ${on ? 'is-on' : ''}`}>
                  <input type="checkbox" checked={on} onChange={() => onToggle(c.id)} />
                  <span className="picker__label" title={`${c.syllabus_code}/${c.component_code}`}>
                    {paperLabel(c.component_code)}
                  </span>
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
}

/** Wrap the searched substring of `text` in <mark>; plain text when not searching. */
function mark(text, query) {
  const s = text ?? ''
  if (!query) return s
  const i = s.toLowerCase().indexOf(query)
  if (i === -1) return s
  return (
    <>
      {s.slice(0, i)}
      <mark>{s.slice(i, i + query.length)}</mark>
      {s.slice(i + query.length)}
    </>
  )
}
