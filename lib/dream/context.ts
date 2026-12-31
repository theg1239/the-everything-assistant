import { extractTool, searchTool } from '@parallel-web/ai-sdk-tools'
import { readCampusDocument } from '@/lib/campus/documents'
import { dayMs, indiaDay } from '../campus/time'
import { prisma } from '../prisma'
import { campusFacts } from '../campus/facts'
import { CAMPUS_PARTS, type CampusState } from '../campus/types'
import { semesterDates } from '../data/academic-calendar'
import { memoryService } from '../memory/memory-service'
import { getMessMenu } from '../scrapers/mess-menu-scraper'
import { searchPapers } from '../papers/search'
import { searchKnowledgeBase } from '../knowledge-tools'
import { noteLine, searchStudentNotes } from '../student-notes/search'
import { loadSyllabi } from '../syllabi'
import { syllabusUrl } from '../output-url'
import type { Evidence, Reader } from './agent'

export { indiaDay }
export const atTime = (day: string, time: string) => new Date(day + 'T' + time + ':00+05:30')

async function forecast(day: string, abortSignal: AbortSignal) {
  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.search = new URLSearchParams({
    latitude: '12.97',
    longitude: '79.16',
    timezone: 'Asia/Kolkata',
    start_date: day,
    end_date: new Date(Date.parse(day) + 2 * dayMs).toISOString().slice(0, 10),
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum',
  }).toString()
  const response = await fetch(url, { signal: abortSignal })
  if (!response.ok) return null
  const { daily, daily_units: units } = await response.json()
  return { source: 'open-meteo.com', units, daily }
}

export function reader(userId: string, day: string): Reader {
  return async (query, abortSignal) => {
    const tools = { toolCallId: crypto.randomUUID(), messages: [], context: {}, abortSignal }
    switch (query.kind) {
      case 'document':
        return readCampusDocument(userId, {
          kind: query.source,
          course: query.course,
          id: query.id,
        })
      case 'conversation':
        if (!(await memoryService.isMemoryEnabled(userId))) return null
        return prisma.message.findMany({
          where: {
            chatId: query.chatId,
            chat: { userId, archived: false },
            role: { in: ['user', 'assistant'] },
          },
          orderBy: { created_at: 'desc' },
          take: 12,
          select: { role: true, content: true, created_at: true },
        })
      case 'menu':
        return (await getMessMenu(query.hostel, query.mess, day, undefined, abortSignal)).data
          ?.todayMenu
      case 'campus': {
        const [known, students] = await Promise.all([
          searchKnowledgeBase({ query: query.question }, { abortSignal }),
          searchStudentNotes(query.question, 8, abortSignal),
        ])
        return {
          known: known.chunks.map(chunk => (typeof chunk === 'string' ? chunk : chunk.content)),
          students: students?.map(noteLine) ?? 'unavailable',
        }
      }
      case 'weather':
        return forecast(day, abortSignal)
      case 'web':
        return searchTool.execute!(
          { search_queries: [query.name + ' ' + query.about], mode: 'fast' },
          tools
        )
      case 'syllabus': {
        const file = (await loadSyllabi()).find(({ code }) => code === query.code)?.file
        if (!file) return null
        const contents = await Promise.resolve(
          extractTool.execute!(
            {
              urls: [syllabusUrl(file)],
              objective: 'course units, concepts and learning objectives',
            },
            tools
          )
        ).catch(() => null)
        return { file, contents }
      }
      case 'papers': {
        const { papers } = await searchPapers(query.code, undefined, undefined, abortSignal)
        const matches = papers.filter(p => p.courseCode === query.code)
        const listed = matches
          .slice(0, 6)
          .map(({ examType, year, metadata }) => ({ examType, year, metadata }))
        const urls = matches
          .filter(p => p.url.startsWith('https://'))
          .slice(0, 3)
          .map(p => p.url)
        if (!urls.length) return listed.length ? { papers: listed, questions: null } : null
        const questions = await Promise.resolve(
          extractTool.execute!(
            { urls, objective: 'actual questions, tasks and marks in each paper' },
            tools
          )
        ).catch(() => null)
        return { papers: listed, questions }
      }
    }
  }
}

async function personalContext(userId: string): Promise<Evidence['personal']> {
  const settings = await memoryService.getUserMemorySettings(userId)
  if (!settings.isEnabled) return null
  const [questions, memories] = await Promise.all([
    prisma.message.findMany({
      where: {
        role: 'user',
        chat: { userId, archived: false },
        created_at: { gte: new Date(Date.now() - 14 * 86400000) },
      },
      orderBy: { created_at: 'desc' },
      take: 16,
      select: { chatId: true, content: true, created_at: true },
    }),
    memoryService.getMemoriesForPrompt(userId, 40),
  ])
  return {
    autoSave: settings.autoSave,
    questions: questions.map(q => ({
      chatId: q.chatId,
      content: q.content.slice(0, 600),
      date: indiaDay(q.created_at),
    })),
    memories: memories.map(({ id, content }) => ({ id, content })),
  }
}

export async function context(
  userId: string,
  state: CampusState,
  now: Date,
  wish: string,
  facts = campusFacts(state, now)
): Promise<Evidence> {
  const [personal, mail] = await Promise.all([
    personalContext(userId),
    prisma.dream.findMany({
      where: { userId, OR: [{ sentAt: { not: null } }, { feedback: { not: null } }] },
      orderBy: { day: 'desc' },
      take: 4,
      select: { email: true, feedback: true },
    }),
  ])
  return {
    day: indiaDay(now),
    time: now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata' }),
    facts,
    personal,
    mail,
    wish,
    pages: state.pages.slice(0, 10).map(page => ({ ...page, body: page.body.slice(0, 8000) })),
    changed: state.changes
      .filter(c => +now - Date.parse(c.at) < 2 * 86400000)
      .slice(0, 32)
      .map(c => c.text),
    courses: state.courses,
    lectures: state.courses.flatMap(({ code }) =>
      state.lectures.filter(lecture => lecture.course === code).slice(0, 5)
    ),
    messages: state.messages
      .slice(0, 16)
      .map(message => ({ ...message, text: message.text.slice(0, 600) })),
    daysOff: state.daysOff.filter(d => d.day >= indiaDay(now)).slice(0, 12),
    calendar: semesterDates.filter(date => date.to >= indiaDay(now)),
    notRead: CAMPUS_PARTS.filter(part => !state.sync.parts[part].syncedAt),
    outOfDate: CAMPUS_PARTS.flatMap(part => {
      const { syncedAt, stale } = state.sync.parts[part]
      return syncedAt && stale ? { part, readOn: indiaDay(new Date(syncedAt)) } : []
    }),
    assignments: state.deadlines
      .filter(a => !a.done)
      .map(({ id, course, title }) => ({ id, course, title })),
  }
}
