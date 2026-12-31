import * as z from 'zod'
import { everyTerm } from '../papers/terms'
import type { Found, PaperQuery } from '../papers/search'
import { heldIn } from '../papers/held-in'
import { labelHasExamType } from './exam-type'


const responseSchema = z.object({ data: z.object({ papers: z.array(z.unknown()) }) })
const paperSchema = z.object({
  subject: z.string(),
  file_url: z.string(),
  exam: z.string().catch(''),
  year: z.string().catch(''),
  slot: z.string().catch(''),
  semester: z.string().catch(''),
  campus: z.string().catch(''),
})

export async function searchSharedPapers(
  { codes, terms, examType, year }: PaperQuery,
  signal: AbortSignal
): Promise<Found> {
  const endpoint = process.env.SHARED_PAPERS_URL
  if (!endpoint) throw new Error('SHARED_PAPERS_URL is not configured')
  const { rows, whole } = await everyTerm(terms, async term => {
    const response = await fetch(`${endpoint}?subject=${encodeURIComponent(term)}`, {
      headers: { accept: 'application/json' },
      signal,
    })
    if (!response.ok) throw new Error(`Shared papers responded with ${response.status}`)
    const rows = responseSchema.parse(await response.json()).data.papers
    const papers = rows.flatMap(row => paperSchema.safeParse(row).data ?? [])
    if (rows.length && !papers.length) throw new Error('Shared papers changed their format')
    return papers
  })
  const papers = rows.flatMap(paper => {
    const campus = /^vellore$/i.test(paper.campus.trim()) ? '' : paper.campus
    const [, title = paper.subject, code = ''] = /^(.*?)\s*\[([^\]]+)\]/.exec(paper.subject) ?? []
    const courseCode = code.trim().toUpperCase()
    if (!codes.includes(courseCode)) return []
    if (examType && !labelHasExamType(paper.exam, examType)) return []
    if (year && !heldIn(year, paper.year, paper.semester)) return []
    return {
      courseCode,
      title: title.trim(),
      url: paper.file_url,
      source: '',
      metadata: [paper.slot, paper.semester.replace(/ semester$/i, ''), campus].filter(Boolean).join(' '),
      examType: paper.exam,
      year: paper.year,
    }
  })
  return { papers, whole }
}
