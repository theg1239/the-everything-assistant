import { getCourseByCode, isCourseCodeFormat, normalizeCourseCode, searchCourseCatalog } from '../course-map'
import { searchExamCooker } from '../scrapers/examcooker'
import { searchSharedPapers } from '../scrapers/shared-papers'
import { searchArchive } from './archive'
import { ownPaperLinks } from './files'
import { oncePerSitting } from './same-paper'

export interface Paper {
  courseCode: string
  title: string
  url: string
  source: string
  metadata: string
  examType: string
  year: string
  note?: string
  added?: string
}

export interface PaperQuery {
  codes: string[]
  terms: string[]
  examType?: string
  year?: string
}

export type Found = { papers: Paper[]; whole: boolean }
const sources: Record<string, (query: PaperQuery, signal: AbortSignal) => Promise<Found>> = {
  Archive: searchArchive,
  Shared: searchSharedPapers,
  ExamCooker: searchExamCooker,
}

async function withTimeout<T>(run: (signal: AbortSignal) => Promise<T>) {
  const controller = new AbortController()
  const { promise: timeout, reject } = Promise.withResolvers<never>()
  const timer = setTimeout(() => {
    controller.abort()
    setImmediate(reject, new Error('Source timed out'))
  }, 5000)
  try {
    return await Promise.race([run(controller.signal), timeout])
  } finally {
    clearTimeout(timer)
  }
}

const isWebUrl = (url: string) => /^https?:\/\//i.test(url) && URL.canParse(url)

type Course = Pick<PaperQuery, 'codes' | 'terms'>

function byCodes(codes: string[]): Course {
  const titles = new Set(codes.flatMap(code => getCourseByCode(code)?.name ?? []))
  return { codes, terms: [...codes.slice(0, 5), ...[...titles].slice(0, 3)] }
}

function resolveCourse(course: string): Course {
  const code = normalizeCourseCode(course)
  if (isCourseCodeFormat(code)) {
    const known = searchCourseCatalog(code).results.map(entry => entry.code)
    return { codes: [code, ...known.filter(other => other.startsWith(code) && other !== code)], terms: [code] }
  }
  return byCodes(searchCourseCatalog(course, 25).results.map(entry => entry.code))
}

export async function searchPapers(course: string | string[], examType?: string, year?: string, abortSignal?: AbortSignal) {
  const query = { ...(typeof course === 'string' ? resolveCourse(course) : byCodes(course)), examType, year }
  if (!query.codes.length) return { codes: [], papers: [], sources: [], unavailable: [] }
  const results = await Promise.all(
    Object.entries(sources).map(async ([name, search]) => ({
      name,
      found: await withTimeout(signal => search(query, abortSignal ? AbortSignal.any([signal, abortSignal]) : signal)).catch(() => null),
    }))
  )
  const papers = new Map<string, Paper>()
  for (const paper of results.flatMap(({ found }) => found?.papers ?? [])) {
    if (isWebUrl(paper.url) && !papers.has(paper.url)) 
      papers.set(paper.url, { ...paper, examType: paper.examType.replace(/^unknown$/i, '') })
  }
  return {
    codes: query.codes,
    papers: ownPaperLinks(oncePerSitting([...papers.values()])),
    sources: results.flatMap(({ name, found }) => (found ? name : [])),
    unavailable: results.flatMap(({ name, found }) => (found?.whole ? [] : name)),
  }
}
