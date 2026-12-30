import * as z from 'zod'
import type { Paper, PaperQuery } from '../papers/search'
import { labelHasExamType } from './exam-type'

export const CODECHEF_SOURCE = 'CodeChef'
const endpoint = 'https://www.papers.codechefvit.com/api/papers'

const responseSchema = z.object({ data: z.object({ papers: z.array(z.unknown()) }) })
const paperSchema = z.object({
  /** "Operating Systems [BCSE303L]" */
  subject: z.string(),
  file_url: z.string(),
  exam: z.string().catch(''),
  year: z.string().catch(''),
  slot: z.string().catch(''),
  semester: z.string().catch(''),
  campus: z.string().catch(''),
})

/** Their search matches any part of "Title [CODE]", so one request covers a code or a title. */
export async function searchCodeChef(
  { codes, terms, examType, year }: PaperQuery,
  signal: AbortSignal
): Promise<Paper[]> {
  const pages = await Promise.all(
    terms.map(async term => {
      const response = await fetch(`${endpoint}?subject=${encodeURIComponent(term)}`, {
        headers: { accept: 'application/json' },
        signal,
      })
      if (!response.ok) throw new Error(`CodeChef responded with ${response.status}`)
      const rows = responseSchema.parse(await response.json()).data.papers
      const papers = rows.flatMap(row => paperSchema.safeParse(row).data ?? [])
      if (rows.length && !papers.length) throw new Error('CodeChef changed its paper format')
      return papers
    })
  )
  return pages.flat().flatMap(paper => {
    // Name the campus only when it is not the one these students attend.
    const campus = /^vellore$/i.test(paper.campus.trim()) ? '' : paper.campus
    const [, title = paper.subject, code = ''] = /^(.*?)\s*\[([^\]]+)\]/.exec(paper.subject) ?? []
    const courseCode = code.trim().toUpperCase()
    if (!codes.includes(courseCode)) return []
    if (examType && !labelHasExamType(paper.exam, examType)) return []
    if (year && !paper.year.includes(year)) return []
    return {
      courseCode,
      title: title.trim(),
      url: paper.file_url,
      source: CODECHEF_SOURCE,
      metadata: [paper.slot, paper.semester.replace(/ semester$/i, ''), campus].filter(Boolean).join(' '),
      examType: paper.exam,
      year: paper.year,
    }
  })
}
