import * as z from 'zod'
import { getAccessStore } from '@/lib/access-store'
import { dayMs, indiaDay } from '@/lib/campus/time'
import { prisma } from '@/lib/prisma'
import { emailBinding } from '@/lib/runtime'
import { vtopProxyBaseUrl, vtopProxyHeaders } from '@/lib/vtop-proxy'

const number = z.coerce.number()
const DAYS = 30

const dayRows = z.array(
  z.object({ day: z.string(), replies: number, guests: number, tokens: number, people: number })
)
const totalRows = z.array(
  z.object({ people: number, joined: number, linked: number, unlinked: number })
)
const modelRows = z.array(z.object({ model: z.string(), calls: number, tokens: number }))
const nightRows = z.array(
  z.object({ day: z.string(), status: z.string(), count: number, sent: number })
)

export type UsageDay = z.infer<typeof dayRows>[number]

export async function readOverview(now = new Date()) {
  const since = new Date(+now - DAYS * dayMs)
  const week = new Date(+now - 7 * dayMs)
  const [days, totals, models, nights] = await Promise.all([
    prisma.$queryRaw`
      SELECT to_char(("createdAt" + INTERVAL '330 minutes')::DATE, 'YYYY-MM-DD') AS day,
        count(*) FILTER (WHERE "stepIndex" = 0 AND "userId" NOT LIKE 'guest:%') AS replies,
        count(*) FILTER (WHERE "stepIndex" = 0 AND "userId" LIKE 'guest:%') AS guests,
        coalesce(sum("totalTokens"), 0) AS tokens,
        count(DISTINCT "userId") FILTER (WHERE "userId" NOT LIKE 'guest:%') AS people
      FROM token_usage WHERE "createdAt" >= ${since} GROUP BY 1`,
    prisma.$queryRaw`
      SELECT (SELECT count(*) FROM users) AS people,
        (SELECT count(*) FROM users WHERE created_at >= ${week}) AS joined,
        (SELECT count(*) FROM vtop_credentials) AS linked,
        (SELECT count(*) FROM campus_syncs WHERE "pausedAt" IS NOT NULL) AS unlinked`,
    prisma.$queryRaw`
      SELECT coalesce(model, 'unknown') AS model, count(*) AS calls, sum("totalTokens") AS tokens
      FROM token_usage WHERE "createdAt" >= ${since} GROUP BY 1 ORDER BY tokens DESC LIMIT 8`,
    prisma.$queryRaw`
      SELECT day, status, count(*) AS count, count("sentAt") AS sent
      FROM dreams WHERE day = (SELECT max(day) FROM dreams) GROUP BY 1, 2`,
  ])
  const used = new Map(dayRows.parse(days).map(day => [day.day, day]))
  const history = Array.from({ length: DAYS }, (_, i): UsageDay => {
    const day = indiaDay(new Date(+now - (DAYS - 1 - i) * dayMs))
    return used.get(day) ?? { day, replies: 0, guests: 0, tokens: 0, people: 0 }
  })
  const night = nightRows.parse(nights)
  const pagesBy = (status: string) =>
    night.filter(row => row.status === status).reduce((sum, row) => sum + row.count, 0)
  const failed = pagesBy('failed')
  const running = pagesBy('running')
  const all = night.reduce((sum, row) => sum + row.count, 0)
  return {
    history,
    today: history.at(-1)!,
    totals: totalRows.parse(totals)[0]!,
    models: modelRows.parse(models),
    night: night[0]
      ? {
          day: night[0].day,
          written: all - failed - running,
          failed,
          running,
          letters: night.reduce((sum, row) => sum + row.sent, 0),
        }
      : null,
  }
}

export interface Check {
  name: string
  ok: boolean
  detail: string
}

async function timed(name: string, run: () => Promise<unknown>): Promise<Check> {
  const start = Date.now()
  try {
    await run()
    return { name, ok: true, detail: `${Date.now() - start} ms` }
  } catch {
    return { name, ok: false, detail: 'not answering' }
  }
}

export async function readHealth(): Promise<Check[]> {
  const [database, vtop] = await Promise.all([
    timed('database', () => prisma.$queryRaw`SELECT 1`),
    timed('VTOP service', async () => {
      const response = await fetch(vtopProxyBaseUrl() + '/stats', {
        headers: vtopProxyHeaders(),
        redirect: 'manual',
        signal: AbortSignal.timeout(20_000),
      })
      await response.body?.cancel()
      if (!response.ok) throw new Error('unavailable')
    }),
  ])
  const present = (name: string, on: unknown): Check => ({
    name,
    ok: !!on,
    detail: on ? 'ready' : 'missing',
  })
  return [
    database,
    vtop,
    present('OpenAI key', process.env.OPENAI_API_KEY),
    present('Anthropic key', process.env.ANTHROPIC_API_KEY),
    present('web search key', process.env.PARALLEL_API_KEY),
    present('email', emailBinding()),
    present('limits', getAccessStore()),
  ]
}
