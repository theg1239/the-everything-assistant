import * as z from 'zod'
import { getCourseByCode } from '../course-map'
import { labelHasExamType } from './exam-type'

const DEBUG_PAPERS =
  process.env.DEBUG_PAPERS_CODECHEF === '1' ||
  process.env.DEBUG_PAPERS_CODECHEF === 'true' ||
  process.env.DEBUG_SCRAPERS === '1' ||
  process.env.DEBUG_SCRAPERS === 'true'

function dbg(...args: unknown[]) {
  if (DEBUG_PAPERS) console.log('[papers-codechef]', ...args)
}

interface Paper {
  title: string
  url: string
  source: string
  metadata: string
  examType: string
  year: string
}

/** Every API field is optional text; a value of another type is treated as absent. */
const apiText = z.string().optional().catch(undefined)

const apiPaperSchema = z.object({
  _id: apiText,
  title: apiText,
  name: apiText,
  paperName: apiText,
  url: apiText,
  downloadUrl: apiText,
  link: apiText,
  paperUrl: apiText,
  finalUrl: apiText,
  final_url: apiText,
  file_url: apiText,
  metadata: apiText,
  description: apiText,
  examType: apiText,
  exam: apiText,
  paperType: apiText,
  year: apiText,
  academicYear: apiText,
  slot: apiText,
  semester: apiText,
  subject: apiText,
  paperDate: apiText,
  paper_link: apiText,
})

type ApiPaper = z.infer<typeof apiPaperSchema>

/** The API returns either a bare array or `{ papers }`. */
const papersApiResponseSchema = z.union([
  z.array(z.unknown()),
  z.object({ success: z.literal(true).optional(), papers: z.array(z.unknown()) }),
])

const parsePapersResponse = (value: unknown): ApiPaper[] => {
  const data = papersApiResponseSchema.parse(value)
  const items = Array.isArray(data) ? data : data.papers
  const rows = items.flatMap(item => {
    const paper = apiPaperSchema.safeParse(item)
    return paper.success ? [paper.data] : []
  })
  if (items.length && !rows.some(p => p.finalUrl || p.final_url || p.downloadUrl || p.file_url)) {
    throw new Error('Missing CodeChef links')
  }
  return rows
}

const papersCountSchema = z.array(z.object({ name: z.string(), count: z.number() }))

interface ScraperResult {
  success: boolean
  papers: Paper[]
  error?: string
  source: string
  searchUrl?: string
}

const source = 'papers.codechefvit.com'
const endpoint = 'https://papers.codechefvit.com/api/papers'

export async function scrapePapersCodeChef(
  courseCode: string,
  examType?: string,
  year?: string,
  signal = AbortSignal.timeout(5000)
): Promise<ScraperResult> {
  const name = getCourseByCode(courseCode)?.name ?? courseCode
  const visited = new Set<string>()
  let failed = false

  async function load(url: string) {
    signal.throwIfAborted()
    const response = await fetch(url, { headers: { accept: 'application/json' }, signal })
    if (!response.ok) throw new Error('CodeChef request failed')
    return response.json()
  }

  async function search(subject: string) {
    if (visited.has(subject)) return
    visited.add(subject)
    const searchUrl = endpoint + '?subject=' + encodeURIComponent(subject)
    try {
      const items = parsePapersResponse(await load(searchUrl))
      const papers = items.flatMap(paper => mapPaper(paper, courseCode, examType, year))
      if (papers.length) return { success: true, source, searchUrl, papers }
    } catch {
      failed = true
    }
    return undefined
  }

  const byName = await search(name)
  if (byName) return byName
  try {
    const counts = papersCountSchema.parse(await load(endpoint + '/count'))
    const match = counts
      .filter(
        entry =>
          entry.name.toLowerCase().includes(courseCode.toLowerCase()) ||
          entry.name.toLowerCase().includes(name.toLowerCase())
      )
      .sort((a, b) => b.count - a.count)[0]
    if (match) {
      const byAlias = await search(match.name)
      if (byAlias) return byAlias
    }
  } catch {
    failed = true
  }

  const byCode = await search(courseCode)
  dbg('searched', { courseCode, visited, failed })
  return byCode ?? { success: !failed, source, papers: [] }
}

function mapPaper(paper: ApiPaper, courseCode: string, examType?: string, year?: string): Paper[] {
  const title =
    paper.title ||
    paper.name ||
    paper.paperName ||
    `${paper.subject || courseCode} ${paper.exam || ''} ${paper.slot || ''} ${paper.year || ''} ${paper.semester || ''}`.trim()

  let extractedExamType = paper.examType || paper.exam || paper.paperType || examType || ''
  if (!extractedExamType || extractedExamType === 'unknown') {
    const titleLower = title.toLowerCase()
    if (titleLower.includes('cat-1') || titleLower.includes('cat 1')) extractedExamType = 'CAT-1'
    else if (titleLower.includes('cat-2') || titleLower.includes('cat 2'))
      extractedExamType = 'CAT-2'
    else if (titleLower.includes('fat') || titleLower.includes('final')) extractedExamType = 'FAT'
    else if (titleLower.includes('quiz')) extractedExamType = 'Quiz'
  }

  let extractedYear = paper.year || paper.academicYear || year || ''
  if (!extractedYear || extractedYear === 'unknown') {
    const yearMatch = title.match(/20\d{2}/)
    if (yearMatch) extractedYear = yearMatch[0]
  }

  const finalUrlCandidate = paper.finalUrl || paper.final_url || paper.downloadUrl || paper.file_url

  if (!finalUrlCandidate) return []
  const metadata =
    paper.metadata || paper.description || `${paper.slot || ''} ${paper.semester || ''}`.trim()
  if (
    examType &&
    ![title, metadata, extractedExamType].some(field => labelHasExamType(field, examType))
  )
    return []
  if (year && ![title, metadata, extractedYear].some(field => field.includes(year))) return []
  return [
    {
      title: title.replace(/Select$/, '').trim(),
      url: finalUrlCandidate,
      source,
      metadata,
      examType: extractedExamType,
      year: extractedYear,
    },
  ]
}
