import { cache } from 'react'
import { COURSE_MAP } from '@/lib/course-map'
import { kept } from '@/lib/kept'
import { site } from '@/lib/link-preview'
import held from './courses.json'
import { compareExamTypes, normalizeExamLabel } from './exam-names'
import { yearsHeld } from './held-in'
import { searchPapers, type Paper } from './search'

type Held = { code: string; name: string; count: number; from?: number; to?: number }

export const fullCode = (code: string) => (code + 'L' in held ? code + 'L' : code)

export const coursesWithPapers: Held[] = Object.entries(held).flatMap(
  ([code, [count, from, to]]) =>
    COURSE_MAP[code] && fullCode(code) === code
      ? { code, name: COURSE_MAP[code], count: count!, from, to }
      : []
)

export const coursePath = (code: string) => `/features/past-papers/course/${code.toLowerCase()}`

export const coursePapers = cache((code: string) =>
  kept('course-pages', `${site}/_course/${code}`, async () => {
    const { papers, unavailable } = await searchPapers(code)
    const partial = unavailable.length > 0
    return { data: { papers, partial }, ttl: papers.length ? (partial ? 600 : 3 * 3600) : 0 }
  })
)

const examNames: Record<string, string> = {
  'CAT-1': 'CAT 1',
  'CAT-2': 'CAT 2',
  Quiz: 'quiz',
  'Mid-term': 'mid-term',
  'Model papers': 'model',
}

export function describePapers(papers: Pick<Paper, 'examType' | 'title' | 'metadata' | 'year'>[]) {
  const exams = Map.groupBy(papers, ({ examType, title, metadata }) =>
    normalizeExamLabel(examType, title, metadata)
  )
  const years = papers
    .flatMap(({ year, metadata, title }) => yearsHeld(year, metadata, title))
    .map(Number)
  const from = Math.min(...years)
  const to = Math.max(...years)
  const model = exams.get('Model papers')?.length ?? 0
  return {
    count: papers.length - model || papers.length,
    exams: [...exams]
      .filter(([exam]) => exam !== 'Other')
      .sort(([a], [b]) => compareExamTypes(a, b))
      .map(([exam, { length }]) => ({
        exam: examNames[exam] ?? exam,
        count: length,
      })),
    years: !years.length ? '' : from === to ? `${from}` : `${from} to ${to}`,
  }
}

const prefix = (code: string) => code.replace(/\d.*$/, '')

export function nearbyCourses(code: string, limit = 8) {
  const same = coursesWithPapers
    .filter(course => prefix(course.code) === prefix(code))
    .sort((a, b) => a.code.localeCompare(b.code))
  const at = same.findIndex(course => course.code >= code)
  const others = [...same.slice(Math.max(at, 0)), ...same.slice(0, Math.max(at, 0))]
  return others.filter(course => course.code !== code).slice(0, limit)
}
