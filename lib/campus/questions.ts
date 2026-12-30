import { calendarNow, openQuestions } from '@/lib/suggestions'
import { codeOf } from './brief'
import { campusFacts } from './facts'
import { dayMs, indiaClock, indiaDay, mealAt } from './time'
import type { CampusState } from './types'

const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' })
const daysTo = (day: string, today: string) => (Date.parse(day) - Date.parse(today)) / dayMs
const sentenceCase = (text: string) => (/[a-z]/.test(text) ? text : text.toLowerCase())

/** When, the way a student would say it. A date past this week reads better without its day. */
function when(day: string, today: string) {
  const days = daysTo(day, today)
  if (days === 0) return ' today'
  if (days === 1) return ' tomorrow'
  return days < 7 ? ' on ' + weekday.format(new Date(day)).toLowerCase() : ''
}

/** What this student would likely ask today, most pressing first. Reads saved records only. */
export function homeQuestions(state: CampusState, now: Date, count = 4) {
  const today = indiaDay(now)
  const { resting, exam: exams } = calendarNow(today)
  const facts = new Map(campusFacts(state, now).map(fact => [fact.name, fact.value]))
  const nameOf = (key: string) => {
    const course = state.courses.find(c => c.code === key || c.title === key)
    const title = sentenceCase(course?.title ?? key)
    return title.length <= 32 ? title : course && codeOf(course)
  }
  const found: string[] = []

  const exam = state.exams
    .filter(e => e.day >= today && daysTo(e.day, today) <= 14)
    .sort((a, b) => a.day.localeCompare(b.day))[0]
  const examCourse = exam && nameOf(exam.title)
  if (exam && examCourse)
    found.push(`help me revise ${examCourse} for ${exam.kind}${when(exam.day, today)}`)

  const due = state.deadlines
    .filter(d => !d.done && d.day >= today && daysTo(d.day, today) <= 7)
    .sort((a, b) => a.day.localeCompare(b.day))[0]
  const dueCourse = due && nameOf(due.course)
  if (due && dueCourse)
    found.push(`help me start the ${dueCourse} assignment due${when(due.day, today) || ' soon'}`)

  const low = state.courses
    .filter(c => c.attendance?.mustAttend)
    .sort((a, b) => a.attendance!.percent - b.attendance!.percent)[0]
  const lowName = low && nameOf(low.code)
  if (lowName) found.push(`how do I get ${lowName} back to 75%?`)

  const minutes = Number(facts.get('next_minutes') ?? Infinity)
  const next = nameOf(String(facts.get('next_class') ?? ''))
  if (next && minutes < 16 * 60) {
    const tomorrow =
      indiaClock(new Date(+now + minutes * 60_000)).getUTCDate() !== indiaClock(now).getUTCDate()
    found.push(
      tomorrow
        ? `can I skip ${next} tomorrow?`
        : `what should I know before ${next} at ${String(facts.get('next_start')).replace(':00', '')}?`
    )
  }
  found.push(resting ? 'when do classes start again?' : `what’s for ${mealAt(+now)}?`)

  // A different course each day, so the same two do not sit there all semester.
  const names = state.courses.flatMap(course => nameOf(course.code) ?? [])
  const turn = Date.parse(today) / dayMs
  if (names.length) {
    found.push(`past papers for ${names[turn % names.length]}`)
    const other = names[(turn + 1) % names.length]
    if (exams) found.push(`plan my ${exams} revision`)
    if (names.length > 1) found.push(`quiz me on ${other}`)
  }
  return [...new Set([...found, ...openQuestions(now)])].slice(0, count)
}
