import * as z from 'zod'
import { getCourseByCode } from '../course-map'
import { BROWSER_TOOLS_ENABLED } from '../browser-flags'

const paperVaultEntrySchema = z.object({
  subjectName: z.string(),
  paperType: z.string(),
  paperDate: z.string(),
  paperLink: z.string(),
  paperSlot: z.string(),
})

/** A non-array `data` means "no papers"; a malformed entry fails the whole list. */
const paperVaultListSchema = z.object({
  data: z
    .unknown()
    .transform(data => (Array.isArray(data) ? data : []))
    .pipe(z.array(paperVaultEntrySchema)),
})

export async function scrapeVITPaperVault(courseCode: string, examType?: string, year?: string) {
  try {
    const apiResult = await tryVITVaultListAPI(courseCode, examType, year)

    if (apiResult.success) {
      return apiResult
    }

    if (!BROWSER_TOOLS_ENABLED) {
      return {
        success: false,
        papers: [],
        error: 'Browser scraping is disabled (BROWSER_TOOLS_ENABLED = false)',
        source: 'vitpapervault.in',
      }
    }

    console.log('[vitpapervault] API failed, falling back to browser scraping')
    // return await tryBrowserScraping(courseCode, examType, year)
    // Browser fallback is disabled; callers treat `undefined` as "no result from this source".
    return undefined
  } catch (error) {
    console.error('Error scraping vitpapervault.in:', error)
    return {
      success: false,
      papers: [],
      error: error instanceof Error ? error.message : String(error),
      source: 'vitpapervault.in',
    }
  }
}

async function tryVITVaultListAPI(courseCode: string, examType?: string, year?: string) {
  try {
    const resp = await fetch('https://api.vitpapervault.in/api/paper/list', {
      headers: { Accept: 'application/json' },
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
  } catch (err) {
    console.warn('List API failed (network/parse error), falling back:', err)
    return { success: false, papers: [] }
  }
}
