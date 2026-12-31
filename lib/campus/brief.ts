import { searchCourseCatalog } from '@/lib/course-map'
import { semesterDates } from '@/lib/data/academic-calendar'
import { campusFacts } from './facts'
import { CAMPUS_PARTS, type Attendance, type CampusState } from './types'
import { outdated } from './pace'
import { dayMs, indiaDay, slotLabel, timeLabel } from './time'

const weekdays = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

export function codeOf(course: { code: string; title: string }) {
  if (course.code !== course.title) return course.code
  const exact = searchCourseCatalog(course.title, 25).results.filter(
    entry => entry.name.toLowerCase() === course.title.toLowerCase()
  )
  return exact.length === 1 ? exact[0]!.code : undefined
}

function ranges(days: CampusState['daysOff']) {
  const joined: { name: string; from: string; to: string }[] = []
  for (const { day, name } of days) {
    const last = joined.at(-1)
    if (last?.name === name && Date.parse(day) - Date.parse(last.to) <= 3 * dayMs) last.to = day
    else joined.push({ name, from: day, to: day })
  }
  return joined
}

const at = (time: number | null) => (time === null ? undefined : timeLabel(time))
const some = <T>(items: T[]) => (items.length ? items : undefined)

export function attendanceAdvice(a: Attendance) {
  const lab = a.hoursPerSession === 2
  const unit = lab ? '2 hours per lab' : '1 hour per class'
  const sessions = (n: number) =>
    n + ' ' + (lab ? (n === 1 ? 'lab' : 'labs') : n === 1 ? 'class' : 'classes')
  const limit = a.mustAttend
    ? '. attend ' + sessions(a.mustAttend) + ' in a row to reach 75%'
    : ' and stay at or above 75%'
  return `${a.attended}/${a.total} hours (${a.percent}%), ${unit}. counting only classes held so far, can miss ${sessions(a.canMiss)}${limit}`
}

export function overallAttendance(courses: readonly { attendance: Attendance | null }[]) {
  const held = courses.flatMap(course => course.attendance ?? [])
  const total = held.reduce((sum, a) => sum + a.total, 0)
  if (!total) return undefined
  const attended = held.reduce((sum, a) => sum + a.attended, 0)
  return `${attended}/${total} hours (${Math.round((1000 * attended) / total) / 10}%)`
}

export function campusBrief(state: CampusState, now: Date) {
  const { parts } = state.sync
  const read = CAMPUS_PARTS.filter(part => parts[part].syncedAt)
  if (!read.length) return null
  const today = indiaDay(now)
  const facts = new Map(campusFacts(state, now).map(fact => [fact.name, fact.value]))
  const known = (part: (typeof CAMPUS_PARTS)[number], items: unknown[]) =>
    parts[part].syncedAt ? (items.length ? items : 'none listed') : undefined
  return {
    readAt: Object.fromEntries(read.map(part => [part, parts[part].syncedAt])),
    outOfDate: some(read.filter(part => outdated(part, new Date(parts[part].syncedAt!), +now))),
    notRead: some(CAMPUS_PARTS.filter(part => !parts[part].syncedAt)),
    programme: state.profile?.['Program & Branch'],
    school: state.profile?.['School Name'],
    today: facts.get('today_classes'),
    nextClass: facts.has('next_class')
      ? {
          title: facts.get('next_class'),
          day: facts.get('next_day'),
          start: facts.get('next_start'),
          room: facts.get('next_room'),
        }
      : undefined,
    week: weekdays.flatMap((day, weekday) => {
      const classes = state.classes
        .filter(slot => slot.weekday === weekday)
        .map(slot =>
          [
            slotLabel(slot) + (slot.end === null ? ' (end not listed)' : ''),
            slot.title,
            slot.room,
            slot.slot && `slot ${slot.slot}`,
          ]
            .filter(Boolean)
            .join(' ')
        )
      return classes.length ? [{ day, classes }] : []
    }),
    courses: state.courses.map(course => ({
      title: course.title,
      code: codeOf(course),
      faculty: course.faculty ?? undefined,
      attendance: course.attendance ? attendanceAdvice(course.attendance) : undefined,
      marks: some(course.marks.map(({ name, scored, max }) => `${name} ${scored ?? '-'}/${max}`)),
      topics: some(
        state.lectures
          .filter(lecture => lecture.course === course.code)
          .slice(0, 15)
          .map(lecture => lecture.topic)
      ),
    })),
    overallAttendance: overallAttendance(state.courses),
    assignments: known(
      'da',
      state.deadlines
        .filter(item => !item.done)
        .map(({ course, title, day, time }) => ({ course, title, due: day, time: at(time) }))
    ),
    exams: known(
      'exams',
      state.exams.map(({ title, kind, day, time, venue, seat }) => ({
        title,
        kind,
        day,
        time: at(time),
        venue: venue ?? undefined,
        seat: seat ?? undefined,
      }))
    ),
    daysOff: some(ranges(state.daysOff.filter(item => item.day >= today)).slice(0, 8)),
    calendar: semesterDates.filter(date => date.to >= today),
    messages: some(
      state.messages.slice(0, 5).map(({ course, text }) => ({ course, text: text.slice(0, 300) }))
    ),
    libraryDues: state.dues,
    cgpa: state.cgpa,
    credits: state.credits,
    leave: some((state.leave ?? []).slice(0, 5)),
  }
}
