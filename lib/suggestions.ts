import { indiaDay, mealAt } from '@/lib/campus/time'
import { keyDates } from '@/lib/data/academic-calendar'

export function calendarNow(today: string) {
  const current = keyDates.filter(date => date.to >= today)
  return {
    resting: current.some(date => date.from <= today && /vacation|holidays/.test(date.name)),
    exam: current
      .find(date => /^(CAT|theory FAT)/.test(date.name) && date.from > today)
      ?.name.replace(/^theory (FAT).*/, '$1'),
  }
}

export function openQuestions(now: Date) {
  const { resting, exam } = calendarNow(indiaDay(now))
  return [
    resting ? 'when do classes start again?' : `what’s for ${mealAt(+now)}?`,
    exam ? `when does ${exam} start?` : 'how do CAT and FAT exams work?',
    'past papers for database systems',
    'how does relative grading work?',
  ]
}

const wordsOf = (text: string) =>
  (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map(word => word.replace(/s$/, ''))
const filler = new Set([
  '',
  ...wordsOf('a an the for of in on to me my some any all more and with from i is are do does did'),
])

const lookup = /^(?:find|get|show|give|open|search|list|check|when|where|who|which)\b(.+)/i

function repeats(line: string, seen: string[]) {
  const ask = lookup.exec(line)?.[1]
  if (!ask) return false
  const wanted = wordsOf(ask).filter(word => !filler.has(word))
  return seen.some(text => {
    const words = new Set(wordsOf(text))
    return wanted.every(word => words.has(word))
  })
}

export function followUpLines(text: string, seen: string[] = []) {
  const lines = text
    .split('\n')
    .map(line =>
      line
        .trim()
        .replace(/^(?:[-•*]|\d+[.)])\s+/, '')
        .replace(/^new:\s*/i, '')
        .replace(/^[“"](.*)[”"]$/, '$1')
        .replace(/\\[()[\]]|\$/g, '')
    )
    .filter(
      line =>
        !/^said:/i.test(line) &&
        !line.includes('\\') &&
        line.split(/\s+/).length <= 12 &&
        (line.match(/\p{L}{3,}/gu)?.length ?? 0) >= 2 &&
        !/^(?:can|could|would) you\b|^please\b|^i can\b/i.test(line) &&
        !repeats(line, seen)
    )
  return [...new Set(lines)].slice(0, 3)
}
