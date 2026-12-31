import { z } from 'zod'
import { asRecord, readArray, readRecords } from '../narrow'
import { sourceName, webUrl } from '@/lib/output-url'
import { extractCliTables } from '@/lib/hub/parsers/utils'

export type RecordRow = {
  title: string
  group?: string
  detail?: string
  value?: string
  stacked?: boolean
  href?: string
  email?: string
  notes?: string[]
}
export type Table = { heading?: string; headers: string[]; rows: string[][] }
export type Records = {
  rows: readonly RecordRow[]
  tables?: readonly Table[]
  empty?: string
  long?: boolean
}

export function text(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value !== 'string') return ''
  const s = value.trim().replace(/\u2014/g, ' · ')
  if (
    /^[{[]|\{\s*"|<\/?\w+[^>]*>|\b(?:bearer|password|api[_ -]?key|(?:access[_ -]?)?token|continuation|sessionKey|rawInput|rawArgs|queryVTOP|findPastPapers|get[A-Z]\w*Info|mcp_\w+)\b/i.test(
      s
    )
  )
    return ''
  return s
}

export const join = (...values: unknown[]) => values.map(text).filter(Boolean).join(' · ')

export function fields(raw: unknown, keys: string[]): RecordRow[] {
  const record = asRecord(raw)
  return keys.flatMap(key => {
    const value = record?.[key]
    const display = Array.isArray(value) ? value.map(text).filter(Boolean).join(', ') : text(value)
    return display
      ? [{ title: key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase(), value: display }]
      : []
  })
}

const publicFields = [
  'name',
  'title',
  'course',
  'courseCode',
  'examType',
  'year',
  'date',
  'count',
  'total',
  'totalIndexed',
  'status',
  'description',
  'note',
  'trending',
]
const knownColumns = new Set(
  [
    ...publicFields,
    'code',
    'subject',
    'subjectname',
    'subjectcode',
    'coursetitle',
    'coursename',
    'type',
    'credits',
    'faculty',
    'instructor',
    'day',
    'time',
    'timerange',
    'starttime',
    'endtime',
    'slot',
    'room',
    'venue',
    'location',
    'classes',
    'classesattended',
    'totalclasses',
    'attended',
    'percentage',
    'attendance',
    'attendancepercentage',
    '%',
    'marks',
    'exam',
    'assessment',
    'assessmenttitle',
    'maxmarks',
    'maximum',
    'maximummarks',
    'scoredmark',
    'scoredmarks',
    'marksobtained',
    'weightage',
    'weightage%',
    'weightagemark',
    'weightagemarks',
    'grade',
    'semester',
    'gpa',
    'cgpa',
    'amount',
    'due',
    'duedate',
    'book',
    'event',
    'category',
    'maxmark',
    'weightagepercent',
    'classattended',
    'attendedclasses',
    'classesconducted',
    'conducted',
    'attendancerate',
    'company',
    'ctc',
    'placed',
    'avgctc',
    'question',
    'pattern',
    'frequency',
    'topic',
    'answer',
    'response',
    'summary',
    'message',
    'weightagemarks%',
    'start',
    'end',
  ].map(key => key.toLowerCase())
)

export const column = (s: string) => s.toLowerCase().replace(/[\s_-]/g, '')
const table = z
  .object({
    heading: z.string().nullish(),
    title: z.string().optional(),
    headers: z.array(z.string()).min(1),
    rows: z.array(z.array(z.unknown())),
    hasIndex: z.boolean().optional(),
  })
  .transform(({ heading, title, headers, rows, hasIndex }): Table => {
    const indices = headers.flatMap((h, i) => (knownColumns.has(column(h)) ? [i] : []))
    return {
      heading: text(heading || title),
      headers: indices.map(i => headers[i]!.toLowerCase()),
      rows: rows.flatMap(row => {
        const offset = hasIndex && row.length === headers.length + 1 ? 1 : 0
        if (row.length !== headers.length + offset) return []
        const cells = indices.map(i => text(row[i + offset]))
        return cells.some(Boolean) ? [cells] : []
      }),
    }
  })

export function tablesOf(value: unknown): Table[] {
  const source = asRecord(value)
  const tables =
    typeof value === 'string'
      ? extractCliTables(value.replace(/^[^│\n]*[─]{2,}[^│\n]*\n?/gm, ''))
      : (source?.tables ?? (source?.headers ? [source] : []))
  return readArray(tables).flatMap(t => {
    const parsed = table.safeParse(t)
    return parsed.success && parsed.data.rows.length ? [parsed.data] : []
  })
}

export function recordTable(raw: unknown): Table[] {
  const records = readRecords(raw)
  const headers = [...new Set(records.flatMap(row => Object.keys(row)))].filter(h =>
    knownColumns.has(column(h))
  )
  if (!headers.length) return []
  const rows = records.map(r => headers.map(h => text(r[h]))).filter(row => row.some(Boolean))
  return rows.length ? [{ headers, rows }] : []
}

export function general(raw: unknown, toolName?: string): Records {
  const result = asRecord(raw)
  const rows = fields(raw, publicFields)
  if (!rows.length) rows.push(...fields(result?.data, publicFields))
  if (
    typeof raw === 'string' &&
    text(raw) &&
    !raw.includes('│') &&
    !(toolName && raw.includes(toolName))
  )
    rows.push({ title: text(raw) })
  const answer = [result?.answer, result?.response, result?.summary, result?.message]
    .map(text)
    .find(s => s && (!toolName || !s.includes(toolName)))
  if (answer) rows.unshift({ title: answer })
  const pages = new Map<string, RecordRow>()
  for (const source of readRecords(result?.sources)) {
    const href = webUrl(source.url)
    if (!href) continue
    const { origin, pathname } = new URL(href)
    const title = text(source.title) || sourceName(href)
    if (!pages.has(origin + pathname)) pages.set(origin + pathname, { title, href })
  }
  rows.push(...pages.values())
  const tables = tablesOf(result?.data ?? raw)
  if (!tables.length)
    tables.push(...recordTable(result?.results ?? result?.rows ?? result?.data ?? raw))
  return {
    rows: rows.filter(row => !toolName || ![row.title, row.value].some(v => v?.includes(toolName))),
    tables,
    empty: raw === null ? 'null' : undefined,
  }
}
