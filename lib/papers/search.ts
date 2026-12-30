import { isCourseCodeFormat, normalizeCourseCode, searchCourseCatalog } from '../course-map'
import { searchExamCooker } from '../scrapers/examcooker'
import { searchCodeChef } from '../scrapers/papers-codechef'
import { searchArchive } from './archive'

export interface Paper {
  courseCode: string
  title: string
  url: string
  source: string
  metadata: string
  examType: string
  year: string
}

export interface PaperQuery {
  /** Every returned paper belongs to one of these. */
  codes: string[]
  /** What to type into a source's search box: a code, or course titles. */
  terms: string[]
  examType?: string
  year?: string
}

const sources: Record<string, (query: PaperQuery, signal: AbortSignal) => Promise<Paper[]>> = {
  Archive: searchArchive,
  CodeChef: searchCodeChef,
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

/** Turns a course code or a course name into the codes and titles to search for. */
function resolveCourse(course: string): Pick<PaperQuery, 'codes' | 'terms'> {
  const code = normalizeCourseCode(course)
  if (isCourseCodeFormat(code)) {
    // Students often drop the last letter, as in BCSE302 for BCSE302L.
    const known = searchCourseCatalog(code).results.map(entry => entry.code)
    return { codes: [code, ...known.filter(other => other.startsWith(code) && other !== code)], terms: [code] }
  }
  const { results } = searchCourseCatalog(course, 25)
  const titles = new Map(results.map(({ name }) => [name.toLowerCase(), name.trim()]))
  return { codes: results.map(entry => entry.code), terms: [...titles.values()].slice(0, 3) }
}

/** Searches every source at once. A source that fails is named in `unavailable`. */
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
    if (isWebUrl(paper.url) && !papers.has(paper.url)) papers.set(paper.url, paper)
  }
  return {
    codes: query.codes,
    papers: [...papers.values()],
    sources: results.flatMap(({ name, papers }) => (papers ? name : [])),
    unavailable: results.flatMap(({ name, papers }) => (papers ? [] : name)),
  }
}
