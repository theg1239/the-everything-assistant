import { shownPercent } from '@/lib/campus/attendance'
import { asRecord, readRecords, type UnknownRecord } from '../narrow'
import { column, join, recordTable, tablesOf, text, type RecordRow, type Table } from './records'

type Counts = { attended: number; total: number; hours?: number; over?: boolean }
export type Course = { title: string; code: string; rate: number; counts?: Counts }

function integer(s: string | undefined) {
  if (!s || !/^\d+$/.test(s)) return
  const n = Number(s)
  return Number.isSafeInteger(n) ? n : undefined
}

function course(r: Record<string, string>): Course[] {
  const subject =
    r.subject ||
    r.subjectname ||
    r.coursename ||
    r.coursetitle ||
    r.name ||
    r.title ||
    r.course ||
    ''
  const code =
    r.coursecode ||
    r.subjectcode ||
    r.code ||
    subject.match(/\b[A-Z]{2,5}\d{3,4}[A-Z]?\b/i)?.[0] ||
    ''
  const title = subject.replace(code, '').replace(/^[\s:()-]+|[\s:()-]+$/g, '') || subject || code
  const pair = r.classes?.match(/^(\d+)\s*(?:\/|of)\s*(\d+)$/i)
  const attended = integer(
    r.classesattended || r.classattended || r.attendedclasses || r.attended || pair?.[1]
  )
  const total = integer(r.totalclasses || r.classesconducted || r.conducted || r.total || pair?.[2])
  const counts =
    attended !== undefined && total && attended <= total ? { attended, total } : undefined
  const percent = (
    r.percentage ||
    r.attendancepercentage ||
    r.attendancerate ||
    r.attendance ||
    r['%'] ||
    ''
  ).replace(/\s*%$/, '')
  const rate = counts
    ? shownPercent(counts.attended, counts.total)
    : /^\d+(\.\d+)?$/.test(percent)
      ? Math.ceil(Number(percent))
      : NaN
  return title && rate >= 0 && rate <= 100 ? [{ title, code, rate, counts }] : []
}

function slot(r: Record<string, string>): RecordRow[] {
  const title = r.subject || r.course || r.coursename || r.title || r.name
  const time =
    r.time ||
    r.timerange ||
    [r.starttime || r.start, r.endtime || r.end].filter(Boolean).join(' – ')
  return title
    ? [{ title, detail: join(r.slot, r.venue || r.room, r.faculty), value: join(r.day, time) }]
    : []
}

function decode(value: unknown): unknown {
  if (typeof value !== 'string' || !/^\s*[[{]/.test(value)) return value
  try {
    return JSON.parse(value)
  } catch {
    return undefined
  }
}

function entries(tables: Table[]) {
  return tables.flatMap(t =>
    t.rows.map(row =>
      Object.fromEntries([
        ['day', t.heading || ''],
        ...t.headers.map((h, i) => [column(h), row[i] || '']),
      ])
    )
  )
}

const schedule = (tables: Table[]) => ({ rows: entries(tables).flatMap(slot) })
const views: Record<string, (tables: Table[]) => { courses: Course[] } | { rows: RecordRow[] }> = {
  attendance: tables => ({ courses: entries(tables).flatMap(course) }),
  timetable: schedule,
  today: schedule,
  tomorrow: schedule,
  dayafter: schedule,
}

export function academic(raw: UnknownRecord, command: string) {
  const payload = decode(raw.data || raw.output)
  const structured = raw.structured_data ?? asRecord(raw.parsedData)?.structured_data ?? payload
  const record = asRecord(structured)
  const tables = tablesOf(structured)
  if (!tables.length && payload !== structured) tables.push(...tablesOf(payload))
  if (!tables.length) {
    tables.push(
      ...recordTable(
        record?.rows ??
          record?.classes ??
          record?.schedule ??
          record?.sessions ??
          record?.attendance ??
          record?.marks ??
          (Array.isArray(structured) ? structured : payload)
      )
    )
    for (const item of readRecords(record?.courses)) {
      for (const t of recordTable(item.assessments))
        tables.push({ ...t, heading: text(item.title) })
    }
  }
  const mapped = Object.hasOwn(views, command) ? views[command]?.(tables) : undefined
  if (mapped && 'courses' in mapped && mapped.courses.length)
    return { type: 'attendance', data: mapped.courses } as const
  if (mapped && 'rows' in mapped && mapped.rows.length)
    return { type: 'records', data: { rows: mapped.rows } } as const
  return { type: 'records', data: { rows: [], tables } } as const
}
