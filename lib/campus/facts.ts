import { dayMs, indiaClock, slotLabel, timeLabel } from './time'
import { canMissBy } from './attendance'
import { semesterDates } from '@/lib/data/academic-calendar'
import type { CampusState, Fact } from './types'

function duration(minutes: number): string {
  if (minutes === 0) return 'now'
  if (minutes < 0) return duration(-minutes) + ' ago'
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor(minutes / 60) % 24
  const rest = minutes % 60
  return [
    days && (days === 1 ? '1 day' : days + ' days'),
    hours && hours + ' hr',
    rest && rest + ' min',
  ]
    .filter(Boolean)
    .join(' ')
}

const dayLabel = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})
const label = (day: string) => dayLabel.format(new Date(day)).toLowerCase()
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')

function shortId(id: string) {
  let hash = 0
  for (const c of id) hash = Math.imul(hash, 31) + c.charCodeAt(0)
  return (hash >>> 0).toString(36)
}

function itemName(course: string, name: string, id: string) {
  const readable = slug(name)
  return id === course + '/' + name && readable && readable.length <= 10 ? readable : shortId(id)
}

export function campusFacts(state: CampusState, now: Date, calendar = semesterDates): Fact[] {
  const facts: Fact[] = []
  const names = new Set<string>()
  function add(name: string, value: Fact['value'] | null | undefined, about: string) {
    if (value == null || value === '') return
    const base = /^[a-z]/.test(name) ? name : 'c_' + name
    let unique =
      base.length <= 32 ? base : base.slice(0, 13) + '_' + shortId(base) + '_' + base.slice(-10)
    for (let i = 2; names.has(unique); i++) unique = base.slice(0, 25) + '_' + i
    names.add(unique)
    facts.push({ name: unique, value, about })
  }

  const clock = indiaClock(now)
  const weekday = clock.getUTCDay()
  const minute = clock.getUTCHours() * 60 + clock.getUTCMinutes()
  const today = Math.floor(+clock / dayMs)
  const until = (day: string, time: number | null) => {
    const days = Date.parse(day) / dayMs - today
    if (time !== null) return duration(days * 1440 + time - minute)
    return days === 0 ? 'today' : duration(days * 1440)
  }
  const holidays = new Set(state.daysOff.map(item => Date.parse(item.day) / dayMs))
  const breaks = calendar.filter(date => date.kind === 'off')
  for (const { from, to } of breaks)
    for (let day = Date.parse(from); day <= Date.parse(to); day += dayMs) holidays.add(day / dayMs)
  const resting = breaks.find(
    ({ from, to }) => Date.parse(from) / dayMs <= today && Date.parse(to) / dayMs >= today
  )
  const classes = holidays.has(today)
    ? []
    : state.classes.filter(c => c.weekday === weekday).sort((a, b) => a.start - b.start)
  if (state.classes.length || state.sync.parts.timetable.syncedAt) {
    add('today_count', classes.length, 'number of classes today')
    add(
      'today_classes',
      classes
        .map(c => c.title + ' at ' + timeLabel(c.start) + (c.room ? ' in ' + c.room : ''))
        .join(', ') || 'no classes',
      'today’s classes in order'
    )
  }
  const weekdays = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
  for (const [day, name] of weekdays.entries()) {
    const slots = state.classes.filter(c => c.weekday === day).sort((a, b) => a.start - b.start)
    if (!slots.length) continue
    let date = today + ((day - weekday + 7) % 7)
    while (holidays.has(date)) date += 7
    const prefix = 'week_' + name
    add(
      prefix,
      label(new Date(date * dayMs).toISOString()),
      'next teaching date for ' + name + ', including today'
    )
    for (const slot of slots) {
      add(
        prefix + '_' + shortId(slot.course),
        slot.title + ' at ' + slotLabel(slot) + (slot.room ? ' in ' + slot.room : ''),
        name + ' weekly timetable'
      )
    }
  }
  let end: number | null = null
  let gap = 0
  let start = 0
  for (const slot of classes) {
    if (end !== null && slot.start - end > gap) {
      gap = slot.start - end
      start = end
    }
    end = slot.end === null ? null : Math.max(slot.end, end ?? 0)
  }
  if (gap) {
    add('gap_minutes', gap, 'longest break between classes today, in minutes')
    add('gap_start', timeLabel(start), 'start of the longest break today')
    add('gap_end', timeLabel(start + gap), 'end of the longest break today')
    add('gap_length', duration(gap), 'longest break today')
  }
  let next
  let wait = Infinity
  for (const slot of state.classes) {
    let delta = ((slot.weekday - weekday + 7) * 1440 + slot.start - minute) % (7 * 1440)
    while (holidays.has(today + Math.floor((minute + delta) / 1440))) delta += 7 * 1440
    if (delta < wait) {
      next = slot
      wait = delta
    }
  }
  if (next) {
    add('next_class', next.title, 'next class')
    add('next_room', next.room, 'room for the next class')
    add('next_start', timeLabel(next.start), 'start of the next class')
    const day = new Date((today + Math.floor((minute + wait) / 1440)) * dayMs)
    add(
      'next_day',
      label(day.toISOString().slice(0, 10)),
      resting ? 'day classes start again, after the ' + resting.name : 'day of the next class'
    )
    add('next_in', duration(wait), 'time until the next class')
    add('next_minutes', wait, 'minutes until the next class')
  }
  const last = calendar.find(date => date.name === 'last theory class')
  const lastDay = last ? Date.parse(last.to) / dayMs : 0
  const exams = calendar.filter(({ kind, name }) => kind === 'exam' && name.startsWith('CAT'))
  const teaching: number[] = []
  for (let day = today; day <= lastDay; day++)
    if (
      !holidays.has(day) &&
      !exams.some(
        ({ from, to }) => Date.parse(from) / dayMs <= day && day <= Date.parse(to) / dayMs
      )
    )
      teaching.push(day)
  const classesLeft = (code: string) =>
    state.classes
      .filter(slot => slot.course === code)
      .reduce(
        (sum, slot) =>
          sum +
          teaching.filter(
            day =>
              new Date(day * dayMs).getUTCDay() === slot.weekday &&
              (day > today || slot.start > minute)
          ).length,
        0
      )
  for (const course of state.courses) {
    const code = slug(course.code)
    const name = course.title
    add(code + '_faculty', course.faculty, name + ' faculty')
    const a = course.attendance
    if (a) {
      const unit = a.hoursPerSession === 2 ? 'labs' : 'classes'
      add(code + '_attended', a.attended, name + ' hours attended')
      add(code + '_total', a.total, name + ' hours held')
      add(code + '_percent', a.percent, name + ' attendance percentage')
      add(code + '_can_miss', a.canMiss, name + ' ' + unit + ' you can miss at 75%')
      const left = a.hoursPerSession === 2 ? 0 : classesLeft(course.code)
      if (left) {
        const until = ' to the last theory class, holidays and CAT weeks left out'
        add(code + '_left', left, name + ' classes still to come' + until)
        add(
          code + '_can_miss_of_left',
          canMissBy(a.attended, a.total, left),
          name + ' classes you can miss' + until
        )
      }
      add(code + '_must_attend', a.mustAttend, name + ' consecutive ' + unit + ' needed for 75%')
    }
    for (const mark of course.marks) {
      const prefix = code + '_' + slug(mark.name)
      add(prefix + '_score', mark.scored, name + ' ' + mark.name + ' score')
      add(prefix + '_max', mark.max, name + ' ' + mark.name + ' maximum')
    }
  }
  for (const d of state.deadlines) {
    if (d.done) continue
    const prefix = 'da_' + slug(d.course).slice(0, 10) + '_' + itemName(d.course, d.title, d.id)
    const unnamed = d.course === d.title
    const about = d.course + ' · ' + (unnamed ? 'next assignment' : d.title)
    add(prefix + '_title', d.title, about + ' title')
    add(
      prefix + '_due',
      label(d.day) + (d.time === null ? '' : ' at ' + timeLabel(d.time)),
      about + (unnamed ? ' due' : ' due date')
    )
    add(prefix + '_in', until(d.day, d.time), 'time until ' + about + ' is due')
  }
  for (const exam of state.exams) {
    const prefix =
      'exam_' + slug(exam.course).slice(0, 10) + '_' + itemName(exam.course, exam.kind, exam.id)
    const about = exam.title + ' ' + exam.kind
    add(prefix + '_day', label(exam.day), about + ' day')
    add(prefix + '_time', exam.time === null ? null : timeLabel(exam.time), about + ' start')
    add(prefix + '_venue', exam.venue, about + ' venue')
    add(prefix + '_seat', exam.seat, about + ' seat')
    add(prefix + '_in', until(exam.day, exam.time), 'time until ' + about)
  }
  const dayOff = state.daysOff.find(item => Date.parse(item.day) / dayMs >= today)
  if (dayOff) {
    add('next_day_off', label(dayOff.day), 'next day off')
    add('next_day_off_name', dayOff.name, 'occasion for the next day off')
    add('next_day_off_in', until(dayOff.day, null), 'time until the next day off')
  }
  for (const { name, from, to } of calendar
    .filter(d => Date.parse(d.to) / dayMs >= today)
    .slice(0, 4)) {
    const key = 'date_' + slug(name).slice(0, 18)
    add(
      key,
      from === to ? label(from) : label(from) + ' to ' + label(to),
      name + ', official calendar'
    )
    if (Date.parse(from) / dayMs >= today) add(key + '_in', until(from, null), 'time until ' + name)
  }
  add('library_dues', state.dues, 'library dues in rupees')
  add('cgpa', state.cgpa, 'cumulative grade point average')
  add('credits_earned', state.credits?.earned, 'credits earned so far')
  add('credits_registered', state.credits?.registered, 'credits registered so far')
  for (const leave of state.leave ?? []) {
    const prefix = 'leave_' + shortId(leave.from + '/' + leave.to)
    add(
      prefix + '_status',
      leave.status.toLowerCase(),
      'leave from ' + leave.from + ' to ' + leave.to
    )
    add(prefix + '_from', leave.from, 'leave starts')
    add(prefix + '_to', leave.to, 'leave ends')
  }
  return facts
}
