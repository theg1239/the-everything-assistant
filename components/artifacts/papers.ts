import { z } from 'zod'
import { webUrl } from '@/lib/output-url'
import { yearsHeld } from '@/lib/papers/held-in'
import { fileNumbers } from './paper-files'
import { join, text } from './records'

const field = z.unknown().transform(text)
const examName = (exam: string) => exam.toUpperCase().replace(/^CAT[- ]?([12])$/, 'CAT-$1')
const paper = z
  .object({
    title: field,
    metadata: field,
    semester: field,
    slot: field,
    year: field,
    academicYear: field,
    source: field,
    note: field,
    courseCode: field,
    examType: field,
    exam: field,
    paperType: field,
    url: field,
    link: field,
    pdfUrl: field,
    downloadUrl: field,
    final_url: field,
  })
  .partial()
  .transform(p => {
    const label = [p.title, p.metadata].join(' ')
    const exam =
      p.examType || p.exam || p.paperType || label.match(/\b(?:FAT|CAT[- ]?[12]?)\b/i)?.[0] || ''
    const year = p.year || p.academicYear || label.match(/\b20\d{2}(?:[-–]\d{2,4})?\b/)?.[0] || ''
    return {
      title: p.title || 'past paper',
      code: p.courseCode || label.match(/\b[A-Z]{2,5}\d{3,4}[A-Z]?\b/i)?.[0] || '',
      year,
      years: yearsHeld(year, p.semester, label),
      exam: examName(exam),
      slot: p.slot || label.match(/\b[A-G][12]\b/i)?.[0]?.toUpperCase() || '',
      archive: join(
        p.source,
        (p.semester || label.match(/\b(fall|winter|summer)\b/i)?.[0])
          ?.toLowerCase()
          .replace(/ semester$/, ''),
        label.match(/\b(?:chennai|bhopal|amaravati|ap)\b/i)?.[0]?.toLowerCase(),
        p.note
      ),
      link: webUrl(p.link || p.url || p.pdfUrl || p.downloadUrl || p.final_url),
    }
  })

export const papers = z
  .object({
    courses: z.array(z.object({ code: field, name: field.optional() })).catch([]),
    courseCode: field.optional(),
    courseName: field.optional(),
    totalFound: z.number().int().positive().optional(),
    exam: field.optional(),
    heldIn: field.optional(),
    papers: z.array(paper.nullable().catch(null)).optional(),
    rankedPapers: z.array(paper.nullable().catch(null)).optional(),
  })
  .transform(r => {
    const items = (r.papers ?? r.rankedPapers ?? [])
      .filter(p => p !== null)
      .filter(p => p.link || p.exam || p.code)
    const files = fileNumbers(
      items,
      p => join(p.code, p.exam || p.title, p.year, p.slot, p.archive),
      p => p.link || ''
    )
    for (const item of items) {
      if (item.link) item.archive = join(item.archive, files.get(item.link))
    }
    const codes = [...new Set(items.map(p => p.code).filter(Boolean))]
    const code =
      codes.length === 1 ? codes[0] : codes.length ? '' : r.courseCode || r.courses[0]?.code
    const title = r.courses.find(c => c.code === code)?.name || r.courseName || 'past papers'
    const exam = examName(r.exam ?? '')
    return {
      items,
      title,
      code,
      total: r.totalFound,
      exam: items.some(p => p.exam.split(' + ').includes(exam)) ? exam : '',
      year: items.some(p => p.years.includes(r.heldIn ?? '')) ? (r.heldIn ?? '') : '',
    }
  })
export type Papers = z.output<typeof papers>
