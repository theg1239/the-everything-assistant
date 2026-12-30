import * as z from 'zod'
import { getCourseByCode } from '../course-map'

const paperVaultEntrySchema = z.object({
  subjectName: z.string(),
  paperType: z.string(),
  paperDate: z.string(),
  paperLink: z.string(),
  paperSlot: z.string(),
})

const paperVaultListSchema = z.object({
  success: z.literal(true).optional(),
  data: z.array(paperVaultEntrySchema),
})

export async function scrapeVITPaperVault(
  courseCode: string,
  examType?: string,
  year?: string,
  signal = AbortSignal.timeout(5000)
) {
  try {
    const resp = await fetch('https://api.vitpapervault.in/api/paper/list', {
      headers: { Accept: 'application/json' },
      signal,
    })
    if (!resp.ok) throw new Error(`status ${resp.status}`)

    const all = paperVaultListSchema.parse(await resp.json()).data

    const full = getCourseByCode(courseCode)?.name ?? courseCode
    const plainName = full.replace(/\s*\[.*\]$/, '')

    const filtered = all.filter(p => {
      const sameSubj = p.subjectName.trim().toLowerCase() === plainName.trim().toLowerCase()

      let sameExam = true
      if (examType) {
        const paperType = p.paperType.toLowerCase()
        const examTypeLower = examType.toLowerCase()

        sameExam =
          paperType.includes(examTypeLower) ||
          (examTypeLower === 'cat1' &&
            (paperType.includes('cat 1') || paperType.includes('cat-1'))) ||
          (examTypeLower === 'cat2' &&
            (paperType.includes('cat 2') || paperType.includes('cat-2'))) ||
          (examTypeLower === 'fat' && (paperType.includes('final') || paperType.includes('fat'))) ||
          (examTypeLower === 'quiz' && paperType.includes('quiz'))
      }

      const sameYear = !year || new Date(p.paperDate).getUTCFullYear().toString() === year
      return sameSubj && sameExam && sameYear
    })

    const papers = filtered.map(p => ({
      title: `${p.subjectName} ${p.paperType} (${new Date(p.paperDate).toISOString().slice(0, 10)})`,
      url: p.paperLink,
      source: 'vitpapervault.in',
      metadata: p.paperSlot,
      examType: p.paperType,
      year: new Date(p.paperDate).getUTCFullYear().toString(),
    }))

    return {
      success: true,
      papers: papers.slice(0, 100),
      source: 'vitpapervault.in',
      searchUrl: 'https://api.vitpapervault.in/api/paper/list',
    }
  } catch {
    return { success: false, papers: [] }
  }
}
