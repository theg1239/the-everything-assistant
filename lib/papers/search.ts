import { isCourseCodeFormat, normalizeCourseCode, searchCourseCatalog } from '../course-map'
import { searchExamCooker } from '../scrapers/examcooker'
import { searchSharedPapers } from '../scrapers/shared-papers'
import { searchArchive } from './archive'
import { ownPaperLinks } from './files'

export interface Paper {
  courseCode: string
  title: string
  url: string
  source: string
  metadata: string
  examType: string
  year: string
  note?: string
}

export interface PaperQuery {
  codes: string[]
  terms: string[]
  examType?: string
  year?: string
}

const sources: Record<string, (query: PaperQuery, signal: AbortSignal) => Promise<Paper[]>> = {
  Archive: searchArchive,
  Shared: searchSharedPapers,
  ExamCooker: searchExamCooker,
}

async function withTimeout<T>(run: (signal: AbortSignal) => Promise<T>) {
  const controller = new AbortController()
  const { promise: timeout, reject } = Promise.withResolvers<never>()
  const timer = setTimeout(() => {
    controller.abort()
    reject(new Error('Source timed out'))
  }, 5000)
  try {
    return await Promise.race([run(controller.signal), timeout])
  } finally {
    clearTimeout(timer)
  }
}

const isWebUrl = (url: string) => /^https?:\/\//i.test(url) && URL.canParse(url)

function resolveCourse(course: string): Pick<PaperQuery, 'codes' | 'terms'> {
  const code = normalizeCourseCode(course)
  if (isCourseCodeFormat(code)) {
    const known = searchCourseCatalog(code).results.map(entry => entry.code)
    return { codes: [code, ...known.filter(other => other.startsWith(code) && other !== code)], terms: [code] }
  }
  const { results } = searchCourseCatalog(course, 25)
  const titles = new Map(results.map(({ name }) => [name.toLowerCase(), name.trim()]))
  const codes = results.map(entry => entry.code)
  return { codes, terms: [...codes.slice(0, 5), ...[...titles.values()].slice(0, 3)] }
}

export async function searchPapers(course: string, examType?: string, year?: string, abortSignal?: AbortSignal) {
  const query = { ...resolveCourse(course), examType, year }
  if (!query.codes.length) return { codes: [], papers: [], sources: [], unavailable: [] }
  const results = await Promise.all(
    Object.entries(sources).map(async ([name, search]) => ({
      name,
      papers: await withTimeout(signal => search(query, abortSignal ? AbortSignal.any([signal, abortSignal]) : signal)).catch(() => null),
    }))
  )
  const papers = new Map<string, Paper>()
  for (const paper of results.flatMap(result => result.papers ?? [])) {
    if (isWebUrl(paper.url) && !papers.has(paper.url)) 
      papers.set(paper.url, { ...paper, examType: paper.examType.replace(/^unknown$/i, '') })
  }
  return {
    codes: query.codes,
    papers: ownPaperLinks([...papers.values()]),
    sources: results.flatMap(({ name, papers }) => (papers ? name : [])),
    unavailable: results.flatMap(({ name, papers }) => (papers ? [] : name)),
  }
}
