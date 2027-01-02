import { cache } from 'react'
import { COURSE_MAP } from '@/lib/course-map'
import { kept } from '@/lib/kept'
import { site } from '@/lib/link-preview'
import held from './courses.json'
import { compareExamTypes, normalizeExamLabel } from './exam-names'
import { yearsHeld } from './held-in'
import { searchPapers, type Paper } from './search'

type Held = { code: string; name: string; count: number; added?: string }

const enoughToList = 3
const index = held as unknown as Record<string, [count: number, added?: string]>

export const fullCode = (code: string) => (code + 'L' in index ? code + 'L' : code)

export const coursesWithPapers: Held[] = Object.entries(index).flatMap(([code, [count, added]]) =>
  COURSE_MAP[code] && fullCode(code) === code ? { code, name: COURSE_MAP[code], count, added } : []
)

export const listedCourses = coursesWithPapers.filter(({ count }) => count >= enoughToList)

export const isListed = (code: string, count: number, partial: boolean) =>
  Math.max(count, partial ? (index[code]?.[0] ?? 0) : 0) >= enoughToList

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

export function describePapers(
  papers: Pick<Paper, 'examType' | 'title' | 'metadata' | 'year' | 'added'>[]
) {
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
    added: papers
      .flatMap(({ added }) => added ?? [])
      .sort()
      .at(-1),
  }
}

const prefix = (code: string) => code.replace(/\d.*$/, '')

const sameName = (a: string, b: string) =>
  COURSE_MAP[a]?.toLowerCase() === COURSE_MAP[b]?.toLowerCase()

export const otherCodes = (code: string) =>
  coursesWithPapers
    .filter(other => other.code !== code && sameName(other.code, code))
    .sort((a, b) => b.count - a.count)

export function nearbyCourses(code: string, limit = 8) {
  const same = coursesWithPapers
    .filter(course => prefix(course.code) === prefix(code))
    .sort((a, b) => a.code.localeCompare(b.code))
  const at = same.findIndex(course => course.code >= code)
  const others = [...same.slice(Math.max(at, 0)), ...same.slice(0, Math.max(at, 0))]
  return others.filter(course => !sameName(course.code, code)).slice(0, limit)
}
