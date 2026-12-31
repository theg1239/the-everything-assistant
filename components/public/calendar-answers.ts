import { dayMs, indiaDay } from '@/lib/campus/time'
import { semesterDates, tentative, termOn, type CampusDate } from '@/lib/data/academic-calendar'
import { workingSaturdays } from '@/lib/data/working-saturdays'
import type { Answer } from './answers'

type Range = Pick<CampusDate, 'from' | 'to'>

const list = new Intl.ListFormat('en-GB')
const words = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options })
    .format(Date.parse(day))
    .toLowerCase()

export function inWords({ from, to }: Range) {
  const day = { weekday: 'long', day: 'numeric', month: 'long' } as const
  const year = { ...day, year: 'numeric' } as const
  if (from === to) return words(from, year)
  return `${words(from, from.slice(0, 4) === to.slice(0, 4) ? day : year)} to ${words(to, year)}`
}

const daysOff = (dates: CampusDate[], today: string) =>
  dates.reduce(
    (sum, { from, to }) =>
      sum + (Date.parse(to) - Date.parse(from > today ? from : today)) / dayMs + 1,
    0
  )

export function calendarTerm(now: Date) {
  const name = termOn(indiaDay(now)).name.toLowerCase()
  return { name, year: name.split(' ').at(-1)! }
}

export function calendarAnswers(now: Date): Answer[] {
  const today = indiaDay(now)
  const { name, year } = calendarTerm(now)
  const exams = semesterDates.filter(({ kind }) => kind === 'exam')
  const off = semesterDates.filter(({ kind, to }) => kind === 'off' && to >= today)
  const later = tentative.filter(({ from }) => from > today)
  const answers: (Answer | false)[] = [
    exams.length > 0 && [
      `when are CAT 1, CAT 2 and FAT in ${name}?`,
      `${list.format(exams.map(exam => `${exam.name}${exam.from === exam.to ? ' on' : ' is'} ${inWords(exam)}`))}. your own slot, time and venue come later in the exam schedule on VTOP.`,
    ],
    off.length > 0 && [
      `what holidays are left at VIT Vellore in ${name}?`,
      `${list.format(off.map(day => `${day.name}, ${inWords(day)}`))}. that is ${daysOff(off, today)} days from today, weekends inside them included.`,
    ],
    workingSaturdays.metadata?.winterSemester === year && [
      `are there working saturdays in ${name}?`,
      'the calendar names none. when a saturday becomes a class day, a notice on VTOP says which day’s timetable it follows.',
    ],
    later.length > 0 && [
      'when does the next semester start?',
      `${list.format(later.map(term => `the ${term.name} on ${inWords(term)}`))}. these dates are tentative.`,
    ],
  ]
  return answers.filter(answer => answer !== false)
}
