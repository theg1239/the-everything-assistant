import { scrapeExamCooker } from '../scrapers/examcooker'
import { scrapePapersCodeChef } from '../scrapers/papers-codechef'
import { scrapeVITPaperVault } from '../scrapers/vit-papervault'
import { searchArchive } from './archive'

type Paper = Awaited<ReturnType<typeof searchArchive>>[number]
type Source = (
  courseCode: string,
  examType: string | undefined,
  year: string | undefined,
  signal: AbortSignal
) => Promise<{ success: boolean; papers: Paper[]; source?: string; error?: string }>

const archive: Source = async (courseCode, examType, year) => ({
  success: true,
  papers: await searchArchive({ courseCode, examType, year }),
})

async function runSource(source: Source, courseCode: string, examType?: string, year?: string) {
  const controller = new AbortController()
  const { promise: timeout, reject } = Promise.withResolvers<never>()
  const timer = setTimeout(() => {
    controller.abort()
    reject(new Error('Source timed out'))
  }, 5000)
  try {
    return await Promise.race([source(courseCode, examType, year, controller.signal), timeout])
  } finally {
    clearTimeout(timer)
  }
}

export async function searchPapers(
  audience: 'public' | 'chat',
  courseCode: string,
  examType?: string,
  year?: string
) {
  const providers: Record<string, Source> = {
    'VIT Papers Archive': archive,
    CodeChef: scrapePapersCodeChef,
    ...(audience === 'public' ? { 'VIT Paper Vault': scrapeVITPaperVault } : {}),
    ExamCooker: scrapeExamCooker,
  }
  const results = await Promise.all(
    Object.entries(providers).map(async ([name, source]) => ({
      name,
      value: await runSource(source, courseCode, examType, year).catch(() => undefined),
    }))
  )
  const papers = new Map<string, Paper>()
  const sources: string[] = []
  const sourceErrors: Array<{ source: string; error: string }> = []
  for (const { name, value } of results) {
    const valid = value?.papers.filter(
      paper => /^https?:\/\//i.test(paper.url) && URL.canParse(paper.url)
    )
    if (!value?.success || value.error || valid?.length !== value.papers.length) {
      sourceErrors.push({ source: name, error: 'source_unavailable' })
    }
    if (!value?.success || !valid) continue
    sources.push(value.source ?? name)
    for (const paper of valid) {
      if (!papers.has(paper.url)) papers.set(paper.url, paper)
    }
  }
  return { papers: [...papers.values()], sources, sourceErrors }
}
