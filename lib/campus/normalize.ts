import { asRecord, asText, getRawText, isRecord } from '@/lib/hub/guards'
import { extractCliTables, normalizeWhitespace, stripAnsiCodes } from '@/lib/hub/parsers/utils'
import schedule from '@/public/ffcs/schemas/vellore.json'
import { dayMs, indiaDay, indiaClock } from './time'
import { semesterStart } from '@/lib/data/academic-calendar'
import {
  CAMPUS_PARTS,
  type CampusPart,
  type CampusState,
  type Lecture,
  type Course,
  type Attendance,
} from './types'

export type CampusData = Partial<
  Pick<
    CampusState,
    | 'classes'
    | 'courses'
    | 'deadlines'
    | 'exams'
    | 'dues'
    | 'leave'
    | 'cgpa'
    | 'profile'
    | 'lectures'
    | 'messages'
    | 'daysOff'
  >
>

// Keep existing proxy keys in vtop_snapshots. The interactive calendar and
// the holiday list are separate VTOP commands and must never share a row.
export function snapshotCommand(part: CampusPart) {
  return part === 'messages' ? 'msg' : part === 'calendar' ? 'holiday' : part
}

export function campusPart(command: string) {
  if (command === 'msg' || command === 'class-message') return 'messages'
  if (command === 'holiday') return 'calendar'
  if (command === 'calendar') return undefined
  if (command === 'exam-schedule') return 'exams'
  if (command === 'leave-status') return 'leave'
  return CAMPUS_PARTS.find(part => part === command)
}

type Row = Record<string, unknown>
const rows = (value: unknown): Row[] => (Array.isArray(value) ? value.filter(isRecord) : [])
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
function text(...values: unknown[]) {
  for (const value of values) {
    const s = normalizeWhitespace(asText(value) ?? '')
    if (s && !/^(?:-+|n\/?a|null|unknown)$/i.test(s)) return s
  }
  return ''
}
function numeric(value: unknown) {
  const s = text(value).replace(/^(?:₹|rs\.?|inr)\s*|,|%$/gi, '')
  return /^\d+(?:\.\d+)?$/.test(s) && Number.isFinite(Number(s)) ? Number(s) : null
}

function messageLines(data: Row) {
  return Array.isArray(data.messages)
    ? data.messages.flatMap(s => stripAnsiCodes(asText(s) ?? '').split('\n')).map(s => text(s))
    : []
}

// Every marks table is followed by its total, such as "21.50/50", and preceded by its course.
function marksHeadings(lines: string[]) {
  const named = lines.filter(s => s && !/^no data found/i.test(s))
  return named.flatMap((s, i) => (/^[\d.]+\/\d+$/.test(s) && i ? [named[i - 1]!] : []))
}

// cli-top removes table headings from the rendered text and emits them as messages.
function tableRows(data: Row, output: string, part?: CampusPart) {
  const tables: Row[] = rows(data.tables)
  if (!tables.length) tables.push(...extractCliTables(output))
  const messages = messageLines(data)
  const totals = part === 'marks' ? marksHeadings(messages) : []
  const headings = totals.length
    ? totals
    : messages.filter(s =>
        /\b(?:mon|tue|wed|thu|fri|sat|sun)(?:day|sday|nesday|rsday|urday)?\b|\bexams?\b|\b[A-Z]{2,6}\d{3,4}[A-Z]?\b/i.test(
          s
        )
      )
  return tables.flatMap((table, i) => {
    if (!Array.isArray(table.headers) || !Array.isArray(table.rows)) return []
    const headers = table.headers.map(h => key(text(h)))
    const heading = text(table.heading, table.title, headings[i])
    return table.rows.filter(Array.isArray).map((cells): Row => ({
      heading,
      ...Object.fromEntries(headers.map((h, j) => [h, cells[j]])),
    }))
  })
}

function minutes(value: string) {
  const m = value.match(/\b(\d{1,2}):([0-5]\d)\s*(am|pm)?\b/i)
  if (!m) return null
  let hour = Number(m[1])
  if (hour > 23 || (m[3] && (hour < 1 || hour > 12))) return null
  if (m[3]) hour = (hour % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0)
  return hour * 60 + Number(m[2])
}

const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
function due(value: string, at: Date) {
  if (/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(value)) {
    const date = new Date(value)
    if (!Number.isFinite(+date)) return null
    const clock = indiaClock(date)
    return { day: indiaDay(date), time: clock.getUTCHours() * 60 + clock.getUTCMinutes() }
  }
  const iso = value.match(/\b(\d{4})-(\d\d)-(\d\d)/)
  const local = value.match(/\b(\d{1,2})[-/ ]([a-z]+|\d{1,2})[-/ ](\d{4})\b/i)
  const time = minutes(value.replace(/(\d)T(?=\d)/, '$1 '))
  if (iso || local) {
    const month = local?.[2] ?? ''
    const m = Number(iso?.[2] ?? month) || months.indexOf(month.slice(0, 3).toLowerCase()) + 1
    const d = Number(iso?.[3] ?? local?.[1])
    const year = Number(iso?.[1] ?? local?.[3])
    const day = [year, String(m).padStart(2, '0'), String(d).padStart(2, '0')].join('-')
    return new Date(Date.UTC(year, m - 1, d)).toISOString().startsWith(day) ? { day, time } : null
  }
  const relative = value.match(/\b(?:in\s+(\d+)\s+days?|(today|tomorrow))\b/i)
  if (!relative) return null
  const days = Number(relative[1] ?? (relative[2]?.toLowerCase() === 'today' ? 0 : 1))
  if (days > 366) return null
  return { day: indiaDay(new Date(+at + days * dayMs)), time }
}

function courseOf(row: Row, fallback?: unknown): Course | null {
  const subject = text(
    row.subject,
    row.subjects,
    row.course,
    row.courseTitle,
    row.coursetitle,
    row.coursename,
    fallback
  )
  const code = text(
    row.code,
    row.courseCode,
    row.coursecode,
    subject.match(/\b[A-Z]{2,6}\d{3,4}[A-Z]?\b/i)?.[0]
  ).toUpperCase()
  const title = text(
    row.coursetitle,
    row.courseTitle,
    row.coursename,
    subject.replace(/\b[A-Z]{2,6}\d{3,4}[A-Z]?\b/i, '').replace(/^[ (:\-–]+|[ )\-–]+$/g, ''),
    code
  )
  if (!title) return null
  return {
    code: code || title,
    title,
    faculty: text(row.faculty, row.facultyname, row.instructor) || null,
    attendance: null,
    marks: [],
  }
}

// A lab is held as two class hours at a time, so what can be missed is counted in whole labs.
function attendance(
  attended: number,
  total: number,
  percentage?: unknown,
  hours: 1 | 2 = 1
): Attendance {
  const percent = numeric(percentage)
  return {
    attended,
    total,
    percent:
      percent !== null && percent <= 100 ? percent : Math.round((10000 * attended) / total) / 100,
    hoursPerSession: hours,
    canMiss: Math.max(0, Math.floor((Math.floor((4 * attended) / 3) - total) / hours)),
    mustAttend: Math.max(0, Math.ceil((3 * total - 4 * attended) / hours)),
  }
}

const weekdays = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const slots = [...schedule.theory, ...schedule.lab]
function classes(records: Row[]): CampusData | null {
  const courses: Course[] = []
  const classes = records.flatMap(row => {
    const course = courseOf(row, row.title)
    if (course && course.title === course.code) course.title = text(row.title, course.code)
    const day = text(row.day, row.weekday, row.heading).toLowerCase().slice(0, 3)
    const weekday = weekdays.indexOf(day)
    if (!course || weekday < 0 || /^(lunch|break|free)$/i.test(course.title)) return []
    const range = text(row.startTime, row.start, row.time, row.timerange, row.timings).split(
      /\s*(?:[-–—]|\bto\b)\s*/i
    )
    const slot =
      !range[0] && text(row.slot)
        ? slots.find(s => asRecord(s.days)?.[day] === row.slot)
        : undefined
    const start = minutes(text(range[0], slot?.start))
    const end = minutes(text(row.endTime, row.end, range[1], slot?.end))
    if (start === null || (end !== null && end <= start)) return []
    courses.push(course)
    return [
      {
        weekday,
        course: course.code,
        title: course.title,
        room: text(row.venue, row.room) || null,
        start,
        end,
      },
    ]
  })
  return classes.length ? { classes, courses } : null
}

function results(part: 'attendance' | 'marks', records: Row[]) {
  const courses = new Map<string, Course>()
  const isLab = (row: Row) => /\blab\b/i.test(text(row.type))
  const theory = new Set(
    records.filter(row => !isLab(row)).map(row => courseOf(row, row.title)?.code)
  )
  for (const row of records) {
    const entry = courseOf(row, part === 'marks' ? row.heading : row.title)
    if (!entry) continue
    const lab = part === 'attendance' && isLab(row)
    // Theory and lab share a name but each needs its own 75%.
    if (lab && theory.has(entry.code)) {
      entry.code += ' lab'
      entry.title += ' lab'
    }
    const course = courses.get(entry.code) ?? entry
    if (part === 'attendance') {
      const counts = text(row.classes, row.classesattended).match(/^(\d+)\s*\/\s*(\d+)$/)
      const attended = numeric(row.attended ?? counts?.[1])
      const total = numeric(row.total ?? counts?.[2])
      if (
        attended === null ||
        !total ||
        attended > total ||
        !Number.isInteger(total) ||
        !Number.isInteger(attended)
      )
        continue
      const prev = course.attendance
      course.attendance = prev
        ? attendance(prev.attended + attended, prev.total + total, undefined, prev.hoursPerSession)
        : attendance(attended, total, row.percentage ?? row.percent, lab ? 2 : 1)
    } else {
      const name = text(row.title, row.assessment, row.assessmenttitle, row.name)
      const max = numeric(row.max ?? row.maxMarks ?? row.maxmarks)
      const raw = text(row.scored, row.scoredMark, row.scoredmark, row.scoredmarks)
      const scored = numeric(raw)
      if (
        !name ||
        !max ||
        (raw && scored === null && !/^(pending|absent|not (?:published|graded))$/i.test(raw)) ||
        (scored !== null && scored > max)
      )
        continue
      course.marks.push({
        name,
        max,
        scored,
        weight: numeric(
          row.weightagePercent ?? row.weightage ?? row.weightagepercent ?? row.weight
        ),
      })
    }
    courses.set(course.code, course)
  }
  return courses.size ? { courses: [...courses.values()] } : null
}

// What cli-top prints when a page has nothing on it yet. That is an answer, not a failure.
const nothingYet: Partial<Record<CampusPart, { said: RegExp; data: CampusData }>> = {
  attendance: { said: /^no attendance data (?:available|found)/im, data: { courses: [] } },
  marks: { said: /^no data found/im, data: { courses: [] } },
  exams: { said: /^no (?:upcoming )?exams (?:scheduled|found)/im, data: { exams: [] } },
  messages: { said: /^no class messages found/im, data: { messages: [] } },
  calendar: { said: /^no upcoming class-impacting holidays found/im, data: { daysOff: [] } },
  leave: { said: /^no leave requests found/im, data: { leave: [] } },
}

/** Headings and message count only. Safe to log, it holds nothing about the student. */
export function resultShape(raw: unknown) {
  const data = asRecord(asRecord(raw)?.structured_data) ?? {}
  return {
    status: text(asRecord(raw)?.status),
    keys: Object.keys(data),
    tables: rows(data.tables).map(table => ({
      headers: Array.isArray(table.headers) ? table.headers.map(h => text(h)) : [],
      rows: Array.isArray(table.rows) ? table.rows.length : 0,
    })),
    messages: Array.isArray(data.messages) ? data.messages.length : 0,
  }
}

export function normalizePart(part: CampusPart, raw: unknown, at: Date): CampusData | null {
  if (
    !isRecord(raw) ||
    raw.success === false ||
    raw.error ||
    (raw.status &&
      raw.status !== 'completed' &&
      !(part === 'da' && raw.status === 'needs_selection')) ||
    (raw.command && raw.command !== part && campusPart(String(raw.command)) !== part)
  )
    return null
  const data = asRecord(raw.structured_data) ?? raw
  const output = getRawText(raw) || (typeof raw.summary === 'string' ? raw.summary : '')
  const table = tableRows(data, output, part)
  const nothing = nothingYet[part]
  if (
    nothing &&
    !table.length &&
    nothing.said.test([stripAnsiCodes(output), ...messageLines(data)].join('\n'))
  )
    return nothing.data
  switch (part) {
    case 'lectures': {
      const lectures = rows(data.lectures).flatMap(row => {
        const day = due(text(row.day), at)?.day ?? null
        const course = text(row.course),
          topic = text(row.topic)
        const materials = numeric(row.materials)
        return course && topic && materials !== null
          ? [{ course, day, topic, module: text(row.module) || null, materials }]
          : []
      })
      return lectures.length ||
        (Array.isArray(data.lectures) && !data.lectures.length && isRecord(data.checked))
        ? { lectures: lectureOutline(lectures, at) }
        : null
    }
    case 'messages': {
      const messages = (table.length ? table : rows(data.messages)).flatMap(row => {
        const message = text(row.message, row.text, row.content, row.classmessage, row.subjectline)
        if (!message) return []
        const course = courseOf(row)?.code ?? null
        const sent = due(text(row.at, row.date, row.postedon, row.datetime), at)
        const time = minutes(text(row.time)) ?? sent?.time
        const instant =
          sent && time != null
            ? new Date(Date.parse(sent.day) + (time - 330) * 60000).toISOString()
            : null
        return [
          {
            course,
            text: message,
            at: instant,
            id: text(row.id, [course, sent?.day, time, message].join('/')),
          },
        ]
      })
      return messages.length ? { messages } : null
    }
    case 'calendar': {
      const daysOff = (table.length ? table : rows(data.daysOff)).flatMap(row => {
        const day = due(text(row.date, row.day), at)?.day
        const reasons = text(row.reason)
          .split(/\s*;\s*/)
          .filter(Boolean)
        const name = text(
          row.occasion,
          row.name,
          row.holiday,
          row.description,
          row.event,
          [...new Set(reasons)].join(', '),
          row.type
        )
        return day && name ? [{ day, name }] : []
      })
      return daysOff.length ? { daysOff: daysOff.sort((a, b) => a.day.localeCompare(b.day)) } : null
    }
    case 'timetable':
      return classes(table.length ? table : rows(data.classes ?? data.schedule))
    case 'attendance':
      return results(part, table.length ? table : rows(data.rows ?? data.courses))
    case 'marks':
      return results(
        part,
        table.length
          ? table
          : rows(data.courses).flatMap(course =>
              rows(course.assessments ?? course.marks).map(mark => ({
                ...mark,
                code: course.code,
                subject: course.title,
              }))
            )
      )
    case 'da': {
      const deadlines = (
        table.length ? table : rows(data.subjects ?? data.deadlines ?? data.assignments)
      ).flatMap(row => {
        const course = courseOf(row, row.heading)
        const value = text(
          row.nextpendingda,
          row.nextDue,
          row.nextdue,
          row.duedate,
          row.dueDate,
          row.due,
          row.deadline,
          row.day
        )
        const date = due(value, at)
        if (!date || !course) return []
        const title = text(row.title, row.assignment, value.match(/^(.+?)\s*\(/)?.[1], course.title)
        return [
          {
            id: text(row.id, course.code + '/' + title),
            course: course.code,
            title,
            ...date,
            time: minutes(text(row.time, row.duetime)) ?? date.time,
            done:
              row.done === true ||
              /^(submitted|completed|graded|uploaded)$/i.test(text(row.status)),
          },
        ]
      })
      return deadlines.length ? { deadlines } : null
    }
    case 'exams': {
      const sections: Row[] = rows(data.sections).flatMap(section =>
        rows(section.exams).map(row => ({ ...row, heading: section.title }))
      )
      const exams = (
        table.length ? table : sections.length ? sections : rows(data.schedule ?? data.exams)
      ).flatMap(row => {
        const course = courseOf(row, row.title)
        const date = due(text(row.examDate, row.examdate, row.date, row.day), at)
        if (!course || !date) return []
        const kind = text(row.kind, row.examtype, row.exam, row.heading, 'exam')
        return [
          {
            id: text(row.id, course.code + '/' + kind),
            course: course.code,
            title: text(row.title, course.title),
            kind,
            ...date,
            time: minutes(text(row.examTime, row.examtime, row.time)) ?? date.time,
            venue: text(row.venue, row.room) || null,
            seat: text(row.seatNo, row.seatno, row.seatnumber, row.seat) || null,
          },
        ]
      })
      return exams.length ? { exams } : null
    }
    case 'cgpa': {
      const cgpa = numeric(
        data.cgpa ??
          table.find(row => row.cgpa)?.cgpa ??
          output.match(/\bcgpa\s*[:=]\s*([\d.]+)/i)?.[1]
      )
      return cgpa !== null && cgpa <= 10 ? { cgpa } : null
    }
    case 'profile': {
      const fields = table.length
        ? table.map(row => [text(row.field), text(row.information, row.value)])
        : Object.entries(asRecord(data.persona) ?? {})
      const profile = Object.fromEntries(
        fields.filter(([k, v]) => k && text(v) && typeof v === 'string')
      )
      return Object.keys(profile).length ? { profile } : null
    }
    case 'library-dues': {
      if (/^no library dues\.?$/im.test(output)) return { dues: 0 }
      const total = table.find(row => /^total$/i.test(text(row.type)))
      const amounts = (total ? [total] : table).map(row => numeric(row.amount))
      const dues =
        numeric(data.total) ??
        (amounts.length && !amounts.includes(null)
          ? amounts.reduce<number>((n, v) => n + (v ?? 0), 0)
          : null)
      return dues !== null ? { dues } : null
    }
    case 'leave': {
      const leave = (table.length ? table : rows(data.requests)).flatMap(row => {
        const from = text(row.from, row.fromdate),
          to = text(row.to, row.todate),
          status = text(row.status)
        return from && to && status ? [{ from, to, status }] : []
      })
      return leave.length ? { leave } : null
    }
  }
}

export function joinCampus(parts: CampusData[]) {
  const courses = new Map<string, Course>()
  for (const entry of parts.flatMap(part => part.courses ?? [])) {
    const prev = courses.get(entry.code)
    courses.set(entry.code, {
      ...entry,
      title: entry.title === entry.code ? (prev?.title ?? entry.title) : entry.title,
      attendance: entry.attendance ?? prev?.attendance ?? null,
      faculty: entry.faculty ?? prev?.faculty ?? null,
      marks: entry.marks.length ? entry.marks : (prev?.marks ?? []),
    })
  }
  const data: CampusData = Object.assign({}, ...parts)
  return {
    ...data,
    courses: [...courses.values()].sort((a, b) => a.code.localeCompare(b.code)),
    classes: (data.classes ?? [])
      .map(slot => ({ ...slot, title: courses.get(slot.course)?.title ?? slot.title }))
      .sort((a, b) => a.weekday - b.weekday || a.start - b.start),
    deadlines: data.deadlines ?? [],
    exams: (data.exams ?? []).map(exam =>
      exam.title === exam.course
        ? { ...exam, title: courses.get(exam.course)?.title ?? exam.title }
        : exam
    ),
    lectures: data.lectures ?? [],
    messages: data.messages ?? [],
    daysOff: data.daysOff ?? [],
  }
}

export function timetableSections(raw: unknown) {
  const data = asRecord(asRecord(raw)?.structured_data) ?? {}
  const records = tableRows(data, getRawText(raw))
  const sections = new Map<string, Set<string>>()
  for (const row of records.length ? records : rows(data.classes)) {
    const code = courseOf(row, row.title)?.code
    const slot = text(row.slot)
    if (!code || !slot) continue
    const slots = sections.get(code) ?? new Set<string>()
    for (const value of slot.toUpperCase().split(/[+, ]+/)) if (value) slots.add(value)
    sections.set(code, slots)
  }
  return sections
}

export function lectureRows(course: string, raw: unknown, at: Date) {
  const table = tableRows(asRecord(asRecord(raw)?.structured_data) ?? {}, getRawText(raw))
  const lectures = table.flatMap(row => {
    const date = due(text(row.date, row.lecturedate), at)
    const topic = text(row.topic, row.topiccovered)
    const materials = numeric(row.refcount ?? row.materials ?? row.materialcount)
    return topic && materials !== null
      ? [{ course, day: date?.day ?? null, module: text(row.module) || null, topic, materials }]
      : []
  })
  return lectureOutline(lectures, at)
}

// Dates on course pages are uploads, often copied from last year. Outside the
// published calendar keep the outline, without implying a date for its topics.
function lectureOutline(rows: Lecture[], at: Date): Lecture[] {
  const today = indiaDay(at)
  const start = semesterStart(today)
  const counts = new Map<string, number>()
  // Count before deduplication. Four identical rows still mean a bulk upload.
  for (const row of rows) {
    if (row.day === null) continue
    const key = row.course + '/' + row.day
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const outline = new Map<string, Lecture>()
  for (const row of rows) {
    const topic = normalizeWhitespace(row.topic.replaceAll('_', ' '))
    if (!topic) continue
    const key = JSON.stringify([row.course, row.module, topic])
    const day =
      start &&
      row.day &&
      row.day >= start &&
      row.day <= today &&
      (counts.get(row.course + '/' + row.day) ?? 0) <= 3
        ? row.day
        : null
    const prev = outline.get(key)
    if (!prev || (day && (!prev.day || day > prev.day))) outline.set(key, { ...row, topic, day })
  }
  return [...outline.values()].sort((a, b) => {
    if (a.day || b.day) return (b.day ?? '').localeCompare(a.day ?? '')
    return (
      a.course.localeCompare(b.course) ||
      (a.module ?? '').localeCompare(b.module ?? '', 'en', { numeric: true })
    )
  })
}
