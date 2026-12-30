import { indiaDay, mealAt } from '@/lib/campus/time'
import { keyDates } from '@/lib/data/academic-calendar'

/** Whether classes are off today, and the next exams by the name students use. */
export function calendarNow(today: string) {
  const current = keyDates.filter(date => date.to >= today)
  return {
    resting: current.some(date => date.from <= today && /vacation|holidays/.test(date.name)),
    exam: current
      .find(date => /^(CAT|theory FAT)/.test(date.name) && date.from > today)
      ?.name.replace(/^theory (FAT).*/, '$1'),
  }
}

/** Questions that suit anyone, today. */
export function openQuestions(now: Date) {
  const { resting, exam } = calendarNow(indiaDay(now))
  return [
    resting ? 'when do classes start again?' : `what’s for ${mealAt(+now)}?`,
    exam ? `when does ${exam} start?` : 'how do CAT and FAT exams work?',
    'past papers for database systems',
    'how does relative grading work?',
  ]
}

/** The model's lines, without anything a student would not send. */
export function followUpLines(text: string) {
  const lines = text
    .split('\n')
    .map(line =>
      line
        .trim()
        .replace(/^(?:[-•*]|\d+[.)])\s+/, '')
        .replace(/^[“"](.*)[”"]$/, '$1')
    )
    .filter(
      line =>
        line.split(/\s+/).length <= 12 &&
        (line.match(/\p{L}{3,}/gu)?.length ?? 0) >= 2 &&
        !/^(?:can|could|would) you\b|^please\b|^i can\b/i.test(line)
    )
  return [...new Set(lines)].slice(0, 3)
}
