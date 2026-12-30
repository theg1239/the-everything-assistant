/**
 * Client-side readers and normalizers for `/api/public/papers/search` responses.
 * Plain narrowing (no zod) keeps the client bundles small.
 */

type JsonRecord = Record<string, unknown>

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export interface CourseCandidate {
  code: string
  name: string
}

export interface PaperSearchSummary {
  success: boolean
  error?: string
  message?: string
  courseCode?: string
  partial?: boolean
  totalFound?: number
  candidates?: CourseCandidate[]
  /** Each paper as an untyped record; pick the fields you need with `pickPaperFields`. */
  papers?: JsonRecord[]
}

export interface NormalizedPaper {
  title: string
  url: string
  source: string
  examType: string
  year?: string
  metadata?: string
  courseCode?: string
}

export const EXAM_TYPE_ORDER = [
  'FAT',
  'CAT 2',
  'CAT 1',
  'CAT',
  'Quiz',
  'Mid-term',
  'Other',
] as const

export function readPaperSearchResponse(value: unknown): PaperSearchSummary {
  if (!isRecord(value)) return { success: false }
  const { success, error, message, courseCode, totalFound, papers, candidates } = value
  const parsedCandidates = Array.isArray(candidates)
    ? candidates
        .filter(isRecord)
        .filter(
          (item): item is { code: string; name: string } =>
            typeof item.code === 'string' && typeof item.name === 'string'
        )
        .map(item => ({ code: item.code, name: item.name }))
    : undefined

  return {
    success: success === true,
    error: typeof error === 'string' ? error : undefined,
    message: typeof message === 'string' ? message : undefined,
    courseCode: typeof courseCode === 'string' ? courseCode : undefined,
    partial: Array.isArray(value.unavailable) && value.unavailable.length > 0,
    totalFound: typeof totalFound === 'number' ? totalFound : undefined,
    candidates: parsedCandidates,
    papers: Array.isArray(papers) ? papers.filter(isRecord) : undefined,
  }
}

/** Copies the listed fields that hold strings (numbers are stringified, e.g. `year: 2023`). */
export function pickPaperFields<K extends string>(
  paper: JsonRecord,
  keys: readonly K[]
): Partial<Record<K, string>> {
  const picked: Partial<Record<K, string>> = {}
  for (const key of keys) {
    const value = paper[key]
    if (typeof value === 'string') picked[key] = value
    else if (typeof value === 'number') picked[key] = String(value)
  }
  return picked
}

const RAW_PAPER_FIELDS = [
  'title',
  'link',
  'url',
  'downloadUrl',
  'paperUrl',
  'source',
  'snippet',
  'description',
  'metadata',
  'name',
  'paperName',
  'examType',
  'year',
  'courseCode',
] as const

export function parseExamType(...labels: (string | undefined)[]): string {
  const text = labels.join(' ').toLowerCase()
  if (text.includes('fat') || text.includes('final')) return 'FAT'
  if (text.includes('cat2') || text.includes('cat 2') || text.includes('cat-2')) return 'CAT 2'
  if (text.includes('cat1') || text.includes('cat 1') || text.includes('cat-1')) return 'CAT 1'
  if (text.includes('cat')) return 'CAT'
  if (text.includes('quiz')) return 'Quiz'
  if (text.includes('mid')) return 'Mid-term'
  return 'Other'
}

export function parseYear(...labels: (string | undefined)[]): string | undefined {
  const text = labels.filter(Boolean).join(' ')
  const match = text.match(/(?:19|20)\d{2}/)
  return match ? match[0] : undefined
}

export function normalizePaper(raw: JsonRecord): NormalizedPaper | null {
  const fields = pickPaperFields(raw, RAW_PAPER_FIELDS)
  const title = (
    fields.title ||
    fields.paperName ||
    fields.name ||
    fields.description ||
    fields.metadata ||
    ''
  ).trim()
  const url = (fields.url || fields.link || fields.downloadUrl || fields.paperUrl || '').trim()
  if (!title || !url) return null

  const metadata = (fields.metadata || fields.snippet || fields.description || '').trim() || undefined
  const examType = parseExamType(fields.examType, title, metadata)
  const year = parseYear(fields.year, title, metadata)
  const source = (fields.source || '').trim()

  return {
    title,
    url,
    source,
    examType,
    year,
    metadata: metadata && metadata !== title ? metadata : undefined,
    courseCode: fields.courseCode,
  }
}

export interface YearGroup {
  year: string
  papers: NormalizedPaper[]
}

export interface ExamGroup {
  examType: string
  years: YearGroup[]
  count: number
}

export function compareExamTypes(a: string, b: string): number {
  const ia = EXAM_TYPE_ORDER.indexOf(a as (typeof EXAM_TYPE_ORDER)[number])
  const ib = EXAM_TYPE_ORDER.indexOf(b as (typeof EXAM_TYPE_ORDER)[number])
  const ra = ia === -1 ? EXAM_TYPE_ORDER.length : ia
  const rb = ib === -1 ? EXAM_TYPE_ORDER.length : ib
  if (ra !== rb) return ra - rb
  return a.localeCompare(b)
}

export function compareYearsDesc(a: string, b: string): number {
  const na = Number(a)
  const nb = Number(b)
  const aValid = Number.isFinite(na) && na > 0
  const bValid = Number.isFinite(nb) && nb > 0
  if (aValid && bValid) return nb - na
  if (aValid) return -1
  if (bValid) return 1
  return a.localeCompare(b)
}

export function groupPapersByExamAndYear(papers: NormalizedPaper[]): ExamGroup[] {
  const byExam = new Map<string, NormalizedPaper[]>()
  for (const paper of papers) {
    const list = byExam.get(paper.examType)
    if (list) list.push(paper)
    else byExam.set(paper.examType, [paper])
  }

  return Array.from(byExam.entries())
    .sort(([a], [b]) => compareExamTypes(a, b))
    .map(([examType, examPapers]) => {
      const byYear = new Map<string, NormalizedPaper[]>()
      for (const paper of examPapers) {
        const key = paper.year ?? 'Undated'
        const list = byYear.get(key)
        if (list) list.push(paper)
        else byYear.set(key, [paper])
      }
      const years = Array.from(byYear.entries())
        .sort(([a], [b]) => compareYearsDesc(a, b))
        .map(([year, yearPapers]) => ({ year, papers: yearPapers }))

      return { examType, years, count: examPapers.length }
    })
}
