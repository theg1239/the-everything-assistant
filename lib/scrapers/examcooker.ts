import * as z from 'zod'
import { indiaDay } from '../campus/time'
import { heldIn, yearsHeld } from '../papers/held-in'
import { everyTerm } from '../papers/terms'
import type { Found, PaperQuery } from '../papers/search'
import { labelHasExamType } from './exam-type'

const ENDPOINT = 'https://examcooker.acmvit.in/api/v2/papers'

const paperSchema = z.object({
  title: z.string(),
  fileUrl: z.string(),
  course: z.object({ code: z.string() }).nullable(),
  examLabel: z.string().nullable(),
  year: z.number().nullable(),
  semester: z.string().nullable(),
  campus: z.string(),
  slot: z.string().nullable(),
  hasAnswerKey: z.boolean(),
  questionPaper: z.object({ id: z.string() }).nullable(),
  createdAt: z.coerce.date().optional().catch(undefined),
})
const responseSchema = z.object({ papers: z.array(z.unknown()) })

async function find(q: string, key: string, signal: AbortSignal) {
  const response = await fetch(`${ENDPOINT}?${new URLSearchParams({ q, limit: '200' })}`, {
    signal,
    headers: { accept: 'application/json', 'x-api-key': key },
  })
  if (!response.ok) throw new Error(`ExamCooker responded with ${response.status}`)
  const rows = responseSchema.parse(await response.json()).papers
  const papers = rows.flatMap(row => paperSchema.safeParse(row).data ?? [])
  if (rows.length && !papers.length) throw new Error('ExamCooker changed its paper format')
  return papers
}

const named = (value: string) => value[0]! + value.slice(1).toLowerCase()

export async function searchExamCooker(
  { codes, terms, examType, year }: PaperQuery,
  signal: AbortSignal
): Promise<Found> {
  const key = process.env.EXAMCOOKER_API_KEY?.trim()
  if (!key) throw new Error('EXAMCOOKER_API_KEY is not configured')
  const { rows, whole } = await everyTerm(terms, term => find(term, key, signal))
  const papers = rows.flatMap(paper => {
    const label = paper.course?.code ?? paper.title.toUpperCase()
    const courseCode = codes.find(code => (paper.course ? label === code : label.includes(code)))
    if (!courseCode) return []
    const exam = paper.examLabel ?? ''
    if (examType && !labelHasExamType(exam, examType)) return []
    const semester = paper.semester && named(paper.semester)
    const held = paper.year ? String(paper.year) : ''
    if (year && !heldIn(year, held, semester ?? '', paper.title)) return []
    const sat = yearsHeld(held, semester ?? '', paper.title)
    return {
      courseCode,
      title: paper.title,
      url: paper.fileUrl,
      source: 'ExamCooker',
      metadata: [paper.slot, semester, paper.campus !== 'VELLORE' && named(paper.campus)]
        .filter(Boolean)
        .join(' '),
      examType: exam,
      year: sat.length === 1 ? sat[0]! : held,
      ...(paper.hasAnswerKey && { note: paper.questionPaper ? 'answer key' : 'with answers' }),
      ...(paper.createdAt && { added: indiaDay(paper.createdAt) }),
    }
  })
  return { papers, whole }
}
