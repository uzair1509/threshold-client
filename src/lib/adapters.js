import {
  getSyllabuses,
  getComponents,
  getBoundaryHistory,
} from './queries'

export async function fetchSyllabuses() {
  const rows = await getSyllabuses()
  return (rows ?? []).map((s) => ({
    code: s.code,
    name: s.title,
    level: s.level,
  }))
}

export async function fetchComponents(syllabusCode) {
  if (!syllabusCode) return []
  return (await getComponents(syllabusCode)) ?? []
}

export async function fetchComponentThresholds(componentId) {
  if (!componentId) return []
  const rows = (await getBoundaryHistory(componentId)) ?? []
  return rows
    .map((s) => ({ ...s, key: `${s.series}${s.year}` }))
    .sort((a, b) => b.year - a.year || seriesRank(b.series) - seriesRank(a.series))
}

function seriesRank(s) {
  return { 'F/M': 0, 'M/J': 1, 'O/N': 2 }[s] ?? 0
}

export const GRADES = ['a', 'b', 'c', 'd', 'e']
