import type { CampusChange } from './types'
import type { CampusData } from './normalize'
import { timeLabel } from './time'

type Change = Pick<CampusChange, 'kind' | 'text' | 'course'>

function when(item: { day: string; time: number | null }) {
  return item.day + (item.time === null ? '' : ' at ' + timeLabel(item.time))
}

export function campusChanges(before: CampusData | null, after: CampusData): Change[] {
  if (!before) return []
  const changes: Change[] = []
  function compare(
    kind: Change['kind'],
    course: string | null,
    label: string,
    old: string | undefined,
    value: string
  ) {
    if (old === value) return
    changes.push({
      kind,
      course,
      text: old ? `${label} changed from ${old} to ${value}.` : `${label} is now ${value}.`,
    })
  }
  for (const course of after.courses ?? []) {
    const code = course.code
    const old = before.courses?.find(c => c.code === code)
    const counts = (c: typeof course) =>
      c.attendance && `${c.attendance.attended}/${c.attendance.total} (${c.attendance.percent}%)`
    if (course.attendance)
      compare(
        'attendance',
        code,
        code + ' attendance',
        (old && counts(old)) || undefined,
        counts(course)!
      )
    for (const mark of course.marks) {
      if (mark.scored === null) continue
      const prev = old?.marks.find(m => m.name === mark.name)
      compare(
        'mark',
        code,
        code + ' ' + mark.name,
        prev?.scored != null ? prev.scored + '/' + prev.max : undefined,
        mark.scored + '/' + mark.max
      )
    }
  }
  for (const slot of after.classes ?? []) {
    const old = before.classes?.find(
      c => c.weekday === slot.weekday && c.start === slot.start && c.course === slot.course
    )
    if (old && slot.room)
      compare(
        'room',
        slot.course,
        slot.course +
          ' room for ' +
          ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][slot.weekday] +
          ' at ' +
          timeLabel(slot.start),
        old.room ?? undefined,
        slot.room
      )
  }
  for (const d of after.deadlines ?? []) {
    const old = before.deadlines?.find(item => item.id === d.id)
    const status = (item: typeof d) => (item.done ? 'submitted' : 'due ' + when(item))
    compare('deadline', d.course, d.course + ' ' + d.title, old && status(old), status(d))
  }
  for (const exam of after.exams ?? []) {
    const old = before.exams?.find(item => item.id === exam.id)
    const details = (e: typeof exam) =>
      [when(e), e.venue, e.seat && 'seat ' + e.seat].filter(Boolean).join(', ')
    compare('exam', exam.course, exam.course + ' ' + exam.kind, old && details(old), details(exam))
  }
  if (after.dues !== undefined && before.dues !== undefined)
    compare('dues', null, 'library dues', '₹' + before.dues, '₹' + after.dues)
  for (const leave of after.leave ?? []) {
    const old = before.leave?.find(item => item.from === leave.from && item.to === leave.to)
    compare(
      'leave',
      null,
      'leave from ' + leave.from + ' to ' + leave.to,
      old?.status.toLowerCase(),
      leave.status.toLowerCase()
    )
  }
  return changes
}
