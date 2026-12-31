import type { PaperRowItem } from '@/components/paper-row'
import { normalizeExamLabel } from '@/lib/papers/exam-names'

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
  courseName?: string
  partial?: boolean
  totalFound?: number
  candidates?: CourseCandidate[]
  papers?: JsonRecord[]
}

export interface NormalizedPaper extends PaperRowItem {
  source: string
  examType: string
}

export function readPaperSearchResponse(value: unknown): PaperSearchSummary {
  if (!isRecord(value)) return { success: false }
  const { success, error, message, courseCode, courseName, totalFound, papers, candidates } = value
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
    courseName: typeof courseName === 'string' ? courseName : undefined,
    partial: Array.isArray(value.unavailable) && value.unavailable.length > 0,
    totalFound: typeof totalFound === 'number' ? totalFound : undefined,
    candidates: parsedCandidates,
    papers: Array.isArray(papers) ? papers.filter(isRecord) : undefined,
  }
}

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
  'slot',
  'courseCode',
  'note',
] as const

export function parseYear(...labels: (string | undefined)[]): string | undefined {
  const text = labels.filter(Boolean).join(' ')
  const match = text.match(/20\d{2}\s*[-–/]\s*20\d{2}|(?:19|20)\d{2}/)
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

  const metadata =
    (fields.metadata || fields.snippet || fields.description || '').trim() || undefined
  const examType = normalizeExamLabel(fields.examType, title, metadata)
  const year = parseYear(fields.year, title, metadata)
  const source = (fields.source || '').trim()

  return {
    title,
    url,
    source,
    examType,
    year,
    slot: fields.slot?.trim() || undefined,
    metadata: metadata && metadata !== title ? metadata : undefined,
    courseCode: fields.courseCode,
    note: fields.note,
  }
}
