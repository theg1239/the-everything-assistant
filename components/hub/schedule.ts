import { asRecord, readRecords, readString } from '@/components/narrow'
import { normalizeAssignments } from '@/lib/hub/daily-briefing'
import type { PersonalHubSnapshot } from '@/types/hub'

const zone = 'Asia/Kolkata'
const dateKey = new Intl.DateTimeFormat('en-CA', { timeZone: zone })
const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: zone,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export function minutes(value?: string) {
  const match = value?.trim().match(/^(\d{1,2}):([0-5]\d)\s*(am|pm)?/i)
  if (!match) return null
  const hour = Number(match[1])
  const meridiem = match[3]?.toLowerCase()
  if (hour > 23 || (meridiem && (hour === 0 || hour > 12))) return null
  return (meridiem ? (hour % 12) + (meridiem === 'pm' ? 12 : 0) : hour) * 60 + Number(match[2])
}

export function timeLabel(time: number) {
  const hour = Math.floor(time / 60)
  return (hour % 12 || 12) + ':' + String(time % 60).padStart(2, '0') + (hour >= 12 ? ' pm' : ' am')
}

export function waitLabel(wait: number) {
  if (wait <= 0) return 'now'
  const hours = Math.floor(wait / 60)
  const rest = wait % 60
  return ['in', hours && `${hours} hr`, rest && `${rest} min`].filter(Boolean).join(' ')
}

/** The storey in a room such as "SJT 402" or "TT G05"; ground is 0. */
export function floorOf(room?: string) {
  const match = room?.match(/(G|\d{1,2})\d{2}[A-Z]?\b/i)?.[1]
  return match === undefined ? undefined : Number(match) || 0
}

export function timestamp(date: Date) {
  return date
    .toLocaleString('en-US', {
      timeZone: zone,
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })
    .toLowerCase()
}

type Lesson = {
  subject: string
  code?: string
  room?: string
  start: number
  end: number | null
  lunch: boolean
}

function courseCode(text?: string) {
  return text?.match(/\b[A-Z]{2,6}\d{3,4}[A-Z]?\b/i)?.[0]?.toUpperCase()
}

function rateFor(lesson: Lesson, snapshot?: PersonalHubSnapshot) {
  const data = asRecord(snapshot?.structured_data)
  const rows = readRecords(data?.rows ?? data?.courses)
  const matches = rows.filter(row => {
    const title = readString(row.subject ?? row.course ?? row.title)
    const code = readString(row.code ?? row.courseCode)?.toUpperCase() || courseCode(title)
    if (code && lesson.code) return code === lesson.code
    return title?.trim().toLowerCase() === lesson.subject.toLowerCase()
  })
  if (matches.length !== 1) return
  const rate = parseFloat(String(matches[0]?.percentage))
  return rate >= 0 && rate <= 100 ? rate : undefined
}

export function today(snapshots: PersonalHubSnapshot[], now: Date) {
  const find = (command: string) => snapshots.find(s => s.command === command)
  const schedule = find('timetable')
  const data = asRecord(schedule?.structured_data)
  const rows = data?.classes ?? data?.sessions ?? data?.schedule
  const weekday = now.toLocaleString('en-US', { timeZone: zone, weekday: 'short' }).toLowerCase()
  const current = minutes(clock.format(now))!
  const day = now
    .toLocaleString('en-GB', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long' })
    .toLowerCase()
  const lessons: Lesson[] = []
  for (const row of readRecords(rows)) {
    if (
      readString(row.day ?? row.weekday ?? row.dayName)
        ?.trim()
        .slice(0, 3)
        .toLowerCase() !== weekday
    )
      continue
    const range = readString(row.startTime ?? row.time ?? row.start ?? row.timeRange)?.split(
      /\s*(?:-|\u2013|\u2014|\bto\b)\s*/i
    )
    const start = minutes(range?.[0])
    const end = minutes(readString(row.endTime ?? row.end) ?? range?.[1])
    if (start === null) continue
    const subject =
      readString(row.subject ?? row.course ?? row.title ?? row.code ?? row.slot)?.trim() || 'class'
    const code = readString(row.code ?? row.courseCode)?.toUpperCase() || courseCode(subject)
    lessons.push({
      subject,
      code,
      room: readString(row.venue ?? row.room ?? row.location),
      start,
      end,
      lunch: row.lunch === true || /\blunch\b/i.test(subject),
    })
  }
  lessons.sort((a, b) => a.start - b.start)
  const upcoming = lessons.filter(l => !l.lunch && l.start >= current)
  const next =
    upcoming[0] ??
    lessons.find(l => !l.lunch && l.end !== null && l.start < current && l.end > current)
  const later = upcoming
    .slice(1)
    .map(l => ({
      time: l.start,
      title: l.subject,
      detail: l.code,
      room: l.room,
      command: 'timetable' as const,
    }))
  const lunch = lessons.find(l => l.lunch && l.start >= current)
  const assignments = normalizeAssignments(find('da'), now).flatMap(item => {
    if (!item.dueDate || !item.nextDue || /^(submitted|completed|graded)$/i.test(item.status ?? ''))
      return []
    const zoned = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(item.nextDue)
    const date = zoned
      ? dateKey.format(item.dueDate)
      : (item.nextDue.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? item.dueDate.toLocaleDateString('en-CA'))
    if (date !== dateKey.format(now)) return []
    const time = minutes(
      zoned ? clock.format(item.dueDate) : item.nextDue.match(/\d{1,2}:\d{2}\s*(?:am|pm)?/i)?.[0]
    )
    if (time !== null && time < current) return []
    return [
      {
        time,
        title: (item.subject ?? 'assignment') + ' due',
        detail: item.status,
        room: undefined,
        command: 'da' as const,
      },
    ]
  })
  const agenda = [
    ...later,
    ...assignments,
    ...(lunch
      ? [
          {
            time: lunch.start,
            title: 'lunch',
            detail: undefined,
            room: lunch.room,
            command: 'mess' as const,
          },
        ]
      : []),
  ].sort((a, b) => (a.time ?? 1440) - (b.time ?? 1440))
  const sync = schedule?.fetchedAt
  const stale = !!sync && dateKey.format(new Date(sync)) !== dateKey.format(now)
  return {
    day,
    current,
    next,
    lessons,
    agenda,
    schedule,
    stale,
    available: Array.isArray(rows),
    rate: next && rateFor(next, find('attendance')),
  }
}
