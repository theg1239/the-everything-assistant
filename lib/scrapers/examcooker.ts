import * as z from 'zod'
import type { Paper, PaperQuery } from '../papers/search'
import { examsIn, labelHasExamType } from './exam-type'

const SOURCE = 'ExamCooker'
const API_ENDPOINT = 'https://examcooker.acmvit.in/api/papers'
const DEFAULT_LIMIT = 80

const SLOT_TAG_REGEX = /^[A-G][1-2]$/i
const SLOT_REGEX = /\b([A-G][1-2])\b/i
const YEAR_RANGE_REGEX = /\b((?:20)?\d{2})\s*-\s*((?:20)?\d{2})\b/
const YEAR_REGEX = /\b(20\d{2})\b/
const COURSE_CODE_REGEX = /([A-Z]{2,4}\d{3}[A-Z]{0,3})/g

const apiText = z.string().nullable().catch(null)

const apiPaperSchema = z.object({
  title: apiText,
  name: apiText,
  paperName: apiText,
  subject: apiText,
  courseName: apiText,
  courseCode: apiText,
  url: apiText,
  paperUrl: apiText,
  link: apiText,
  paper_link: apiText,
  downloadUrl: apiText,
  finalUrl: apiText,
  final_url: apiText,
  file_url: apiText,
  metadata: apiText,
  description: apiText,
  examType: apiText,
  exam: apiText,
  paperType: apiText,
  slot: apiText,
  year: apiText,
  academicYear: apiText,
  subjectCode: apiText,
  tags: z.array(z.unknown()).optional().catch(undefined),
  paperDate: apiText,
  source: apiText,
})

type ApiPaper = z.infer<typeof apiPaperSchema>

const apiResponseSchema = z.object({
  success: z.literal(true),
  papers: z.array(z.unknown()),
})

export async function searchExamCooker(
  { codes, terms, examType, year }: PaperQuery,
  signal: AbortSignal
): Promise<Paper[]> {
  const apiKey = process.env.EXAMCOOKER_API_KEY?.trim()
  if (!apiKey) throw new Error('EXAMCOOKER_API_KEY is not configured')
  const pages = await Promise.all(terms.map(term => queryExamCooker(term, apiKey, signal, examType)))
  const [onlyCode] = codes
  const papers = pages.flat().flatMap(paper => {
    const courseCode = paper.courseCode || (codes.length === 1 ? onlyCode : undefined)
    return courseCode && codes.includes(courseCode) ? { ...paper, courseCode } : []
  })
  return filterByRequestedParams(papers, examType, year)
}

function parseTitle(rawTitle: string): ParsedTitle {
  const cleanTitle = rawTitle
    .replace(/\.pdf$/i, '')
    .replace(/select$/i, '')
    .trim()
  const examType = extractExamType(cleanTitle)
  const slot = extractSlot(cleanTitle)
  const { academicYear, year } = extractYearInfo(cleanTitle)
  const courseCode = extractCourseCode(cleanTitle)
  const courseName = extractCourseName(cleanTitle, courseCode)

  return {
    cleanTitle,
    examType,
    slot,
    year,
    academicYear,
    courseCode,
    courseName,
  }
}

function extractExamType(title: string): string | undefined {
  const patterns: { regex: RegExp; normalize: (value: string) => string }[] = [
    { regex: /\bcat[-\s]?1\b/i, normalize: () => 'CAT-1' },
    { regex: /\bcat[-\s]?2\b/i, normalize: () => 'CAT-2' },
    { regex: /\bfat\b/i, normalize: () => 'FAT' },
    { regex: /\bmid(?:term)?\b/i, normalize: () => 'MID' },
    { regex: /\bquiz\b/i, normalize: () => 'Quiz' },
    { regex: /\bcia\b/i, normalize: () => 'CIA' },
  ]

  for (const { regex, normalize } of patterns) {
    if (regex.test(title)) {
      return normalize(title.match(regex)?.[0] || '')
    }
  }
  return undefined
}

function extractSlot(title: string): string | undefined {
  const match = title.match(SLOT_REGEX)
  return match?.[1]?.toUpperCase()
}

function extractYearInfo(title: string): { academicYear?: string; year?: string } {
  const rangeMatch = title.match(YEAR_RANGE_REGEX)
  if (rangeMatch) {
    const start = normalizeYear(rangeMatch[1])
    const end = normalizeYear(rangeMatch[2])
    if (start && end) {
      return {
        academicYear: `${start}-${end}`,
        year: start,
      }
    }
  }

  const singleMatch = title.match(YEAR_REGEX)
  if (singleMatch) {
    const normalized = normalizeYear(singleMatch[1])
    return { year: normalized, academicYear: normalized }
  }

  return {}
}

function extractCourseCode(title: string): string | undefined {
  let courseCode: string | undefined
  let match: RegExpExecArray | null
  while ((match = COURSE_CODE_REGEX.exec(title.toUpperCase())) !== null) {
    courseCode = match[1]?.toUpperCase()
  }
  COURSE_CODE_REGEX.lastIndex = 0
  return courseCode
}

function extractCourseName(title: string, courseCode?: string): string | undefined {
  let working = title
  if (courseCode) {
    const idx = working.toUpperCase().lastIndexOf(courseCode)
    if (idx > -1) {
      working = working.slice(0, idx)
    }
  }

  working = working.replace(/[-–—]\s*$/, '').trim()

  const tokens = working.split(/\s+/)
  const resultTokens: string[] = []
  let started = false

  for (const token of tokens) {
    if (!started) {
      if (isMetadataToken(token)) {
        continue
      }
      started = true
    }
    resultTokens.push(token)
  }

  const name = resultTokens.join(' ').trim()
  return name || undefined
}

function isMetadataToken(token: string): boolean {
  const normalized = token.replace(/[^a-z0-9-]/gi, '').toLowerCase()
  if (!normalized) return true
  if (/^cat-?\d$/.test(normalized)) return true
  if (/^(fat|quiz|mid|cia)$/.test(normalized)) return true
  if (/^(qp|paper|select)$/.test(normalized)) return true
  if (/^[a-g]\d$/i.test(normalized)) return true
  if (/^\d{2}-\d{2}$/.test(normalized)) return true
  if (/^20\d{2}$/.test(normalized)) return true
  return false
}

function normalizeYear(value?: string): string | undefined {
  if (!value) return undefined
  const digits = value.replace(/\D/g, '')
  if (digits.length === 4) return digits
  if (digits.length === 2) {
    const parsed = parseInt(digits, 10)
    if (!Number.isNaN(parsed)) {
      return (2000 + parsed).toString()
    }
  }
  return undefined
}

function sanitizeTags(tags?: readonly unknown[] | null): string[] {
  if (!Array.isArray(tags)) return []
  return tags.map(tag => (typeof tag === 'string' ? tag.trim() : '')).filter(Boolean)
}

function resolveSlot(
  parsedSlot?: string,
  explicitSlot?: string | null,
  tags: string[] = []
): string | undefined {
  const candidates = [parsedSlot, explicitSlot, ...tags]
  for (const candidate of candidates) {
    if (!candidate) continue
    const trimmed = candidate.trim()
    if (SLOT_TAG_REGEX.test(trimmed)) return trimmed.toUpperCase()
    const match = trimmed.match(SLOT_REGEX)
    const slot = match?.[1]
    if (slot) return slot.toUpperCase()
  }
  return undefined
}

function findYearInList(values: Array<string | undefined | null>): string | undefined {
  for (const value of values) {
    const year = extractYear(value || undefined)
    if (year) return year
  }
  return undefined
}

function buildMetadataParts(parts: Array<string | undefined | null>): string[] {
  return parts.map(part => (part ? part.toString().trim() : '')).filter(Boolean)
}

async function queryExamCooker(
  subject: string,
  apiKey: string,
  signal: AbortSignal,
  examType?: string
) {
  const params = new URLSearchParams({ subject, limit: String(DEFAULT_LIMIT), page: '1' })
  const response = await fetch(`${API_ENDPOINT}?${params}`, {
    signal,
    headers: {
      Accept: 'application/json',
      'User-Agent': 'the-everything-assistant/1.0',
      'x-api-key': apiKey,
    },
  })
  if (!response.ok) throw new Error(`ExamCooker responded with ${response.status}`)
  const { papers: rows } = apiResponseSchema.parse(await response.json())
  const papers = rows.flatMap(row => {
    const paper = apiPaperSchema.safeParse(row).data
    return (paper && mapPaper(paper, examType)) ?? []
  })
  if (rows.length && !papers.length) throw new Error('ExamCooker changed its paper format')
  return papers
}

function mapPaper(paper: ApiPaper, examType?: string): Paper | null {
  const rawTitle =
    paper.title ||
    paper.paperName ||
    paper.name ||
    paper.courseName ||
    paper.subject ||
    paper.courseCode ||
    'Untitled Paper'

  const url =
    paper.finalUrl ||
    paper.final_url ||
    paper.downloadUrl ||
    paper.paperUrl ||
    paper.url ||
    paper.link ||
    paper.paper_link ||
    paper.file_url

  if (!url) {
    return null
  }

  const parsed = parseTitle(rawTitle)
  const several = examsIn(rawTitle)
  const normalizedExam =
    (several.length > 1 && several.join(' + ')) ||
    normalizeExamType(
      paper.examType || paper.exam || paper.paperType || parsed.examType || examType,
      rawTitle
    ) || 'unknown'

  const tags = sanitizeTags(paper.tags)
  const resolvedSlot = resolveSlot(parsed.slot, paper.slot, tags)
  const resolvedYear =
    parsed.year ||
    extractYear(paper.year) ||
    extractYear(paper.academicYear) ||
    findYearInList([paper.metadata, ...tags]) ||
    extractYear(rawTitle) ||
    parsed.academicYear ||
    'unknown'

  const metadataParts = buildMetadataParts([
    paper.metadata,
    parsed.courseName,
    parsed.courseCode || paper.courseCode,
    parsed.academicYear || paper.academicYear,
    resolvedSlot ? `Slot ${resolvedSlot}` : undefined,
  ])

  return {
    courseCode: (paper.courseCode || paper.subjectCode || parsed.courseCode || '').replace(/\s+/g, '').toUpperCase(),
    title: parsed.cleanTitle || rawTitle.trim(),
    url,
    source: SOURCE,
    metadata: metadataParts.join(' · '),
    examType: normalizedExam,
    year: resolvedYear,
  }
}

function normalizeExamType(value?: string | null, fallbackText?: string): string | undefined {
  const normalized = value?.trim()
  if (normalized) {
    return normalizeExamValue(normalized)
  }

  if (fallbackText) {
    return detectExamInText(fallbackText)
  }

  return undefined
}

function normalizeExamValue(value: string): string {
  const normalized = value.trim().toUpperCase()
  if (/CAT[-\s]?1/.test(normalized)) return 'CAT-1'
  if (/CAT[-\s]?2/.test(normalized)) return 'CAT-2'
  if (/FAT/.test(normalized) || /FINAL/.test(normalized)) return 'FAT'
  if (/QUIZ/.test(normalized)) return 'Quiz'
  if (/MID/.test(normalized)) return 'MID'
  if (/CIA/.test(normalized)) return 'CIA'
  return normalized
}

function detectExamInText(text: string): string | undefined {
  if (/cat[-\s]?1/i.test(text)) return 'CAT-1'
  if (/cat[-\s]?2/i.test(text)) return 'CAT-2'
  if (/fat/i.test(text) || /final/i.test(text)) return 'FAT'
  if (/quiz/i.test(text)) return 'Quiz'
  if (/mid(?:term)?/i.test(text)) return 'MID'
  if (/cia/i.test(text)) return 'CIA'
  return undefined
}

function extractYear(source?: string | null): string | undefined {
  if (!source) return undefined
  const rangeMatch = source.match(/(20\d{2})\s*[-/]\s*(20\d{2})/)
  if (rangeMatch) {
    return rangeMatch[1]
  }
  const singleMatch = source.match(/(20\d{2})/)
  if (singleMatch) {
    return singleMatch[1]
  }
  const shortRangeMatch = source.match(/(\d{2})\s*[-/]\s*(\d{2})/)
  if (shortRangeMatch) {
    return `20${shortRangeMatch[1]}`
  }
  return undefined
}

function filterByRequestedParams(papers: Paper[], examType?: string, year?: string): Paper[] {
  let filtered = papers

  if (examType) {
    filtered = filtered.filter(paper =>
      [paper.examType, paper.metadata, paper.title].some(field => labelHasExamType(field, examType))
    )
  }

  if (year) {
    const desiredYear = year.trim()
    filtered = filtered.filter(paper => {
      const fields = [paper.year, paper.metadata, paper.title]
      return fields.some(field => field && field.includes(desiredYear))
    })
  }

  return filtered
}

interface ParsedTitle {
  cleanTitle: string
  examType?: string
  slot?: string
  year?: string
  academicYear?: string
  courseCode?: string
  courseName?: string
}
