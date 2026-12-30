import { searchArchive } from '@/lib/papers/archive'

export async function scrapePapersService(courseCode: string, examType?: string, year?: string) {
  const papers = await searchArchive({ courseCode, examType, year })
  return { success: true, papers, source: 'VIT Papers Archive' }
}
