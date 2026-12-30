import { prisma } from '@/lib/prisma'
import * as z from 'zod'

/** Raw SQL aggregates come back as number / bigint / Decimal / string depending on the driver. */
const sqlNumber = z.unknown().transform(value => Number(value || 0))
const sqlDate = z.union([z.date(), z.string()])

export async function getTotalUsers() {
  return prisma.user.count()
}

export async function getMessagesInLast30Minutes() {
  const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000)
  return prisma.message.count({
    where: {
      created_at: {
        gte: thirtyMinutesAgo,
      },
    },
  })
}

export type HourlyHeat = { ts: number; totalTokens: number }
export type DailyPeak = { day: string; peakHour: number; peakTokens: number }
export type DailyPeaks = { perDay: DailyPeak[]; aggregatedPeakHour: number }
export type ModelTotals = { model: string; totalTokens: number; count: number }
export type UserTotals = { userId: string | null; totalTokens: number; count: number }
export type MovingAvg = { day: string; avg: number }

const dayMs = 86400000

export async function getUsageHistory() {
  const to = new Date()
  const from = new Date(to.getTime() - 90 * dayMs)
  const rows: unknown = await prisma.$queryRaw`
    SELECT date_trunc('day', "createdAt") AS bucket, COUNT(*) AS count,
           SUM("promptTokens") AS "inputTokens", SUM("completionTokens") AS "outputTokens",
           SUM("totalTokens") AS "totalTokens",
           SUM("totalTokens") FILTER (WHERE "createdAt" BETWEEN ${from} AND ${to}) AS recent
    FROM token_usage GROUP BY bucket ORDER BY bucket
  `
  const days = z
    .array(
      z.object({
        bucket: sqlDate,
        count: sqlNumber,
        inputTokens: sqlNumber,
        outputTokens: sqlNumber,
        totalTokens: sqlNumber,
        recent: sqlNumber.nullable(),
      })
    )
    .parse(rows)
  const summaryAllTime = {
    totalPromptTokens: 0,
    totalCompletionTokens: 0,
    totalTokens: 0,
    count: 0,
  }
  const movingAverages: MovingAvg[] = []
  const recentDays: number[] = []
  const lifetimeBuckets = days.map(({ bucket, recent, ...row }) => {
    const date = new Date(bucket)
    summaryAllTime.totalPromptTokens += row.inputTokens
    summaryAllTime.totalCompletionTokens += row.outputTokens
    summaryAllTime.totalTokens += row.totalTokens
    summaryAllTime.count += row.count
    if (recent !== null) {
      recentDays.push(recent)
      if (recentDays.length > 7) recentDays.shift()
      movingAverages.push({
        day: date.toISOString().slice(0, 10),
        avg: Math.round(recentDays.reduce((a, b) => a + b, 0) / recentDays.length),
      })
    }
    return { ts: date.getTime(), totalTokens: row.totalTokens }
  })
  return { lifetimeBuckets, summaryAllTime, movingAverages }
}

async function getHourlyStats() {
  const to = new Date()
  const from = new Date(to.getTime() - 30 * dayMs)
  const since = new Date(to.getTime() - 14 * dayMs)
  const rows: unknown = await prisma.$queryRaw`
    SELECT date_trunc('hour', "createdAt") AS bucket, SUM("totalTokens") AS total,
           SUM("totalTokens") FILTER (WHERE "createdAt" >= ${since}) AS recent
    FROM token_usage WHERE "createdAt" BETWEEN ${from} AND ${to}
    GROUP BY bucket ORDER BY bucket
  `
  const hours = z
    .array(z.object({ bucket: sqlDate, total: sqlNumber, recent: sqlNumber.nullable() }))
    .parse(rows)
  const hourlyHeatmap: HourlyHeat[] = []
  const heat = hours.map(({ bucket, total, recent }) => {
    const d = new Date(bucket)
    const hour = { ts: d.getTime() }
    if (recent !== null) hourlyHeatmap.push({ ...hour, totalTokens: recent })
    return { ...hour, totalTokens: total }
  })
  return { hourlyHeatmap, dailyPeaks: getDailyPeakHours(heat) }
}

function getDailyPeakHours(heat: HourlyHeat[]): DailyPeaks {
  const byDay: Record<string, { hour: number; totalTokens: number }[]> = {}
  for (const h of heat) {
    const d = new Date(h.ts)
    if (Number.isNaN(d.getTime())) continue
    const day = d.toISOString().slice(0, 10)
    const hour = d.getUTCHours()
    const hours = (byDay[day] ??= [])
    hours.push({ hour, totalTokens: h.totalTokens })
  }

  const perDay: DailyPeak[] = Object.entries(byDay)
    .map(([day, arr]) => {
      arr.sort((a, b) => b.totalTokens - a.totalTokens)
      return {
        day,
        peakHour: arr[0]?.hour ?? 0,
        peakTokens: arr[0]?.totalTokens ?? 0,
      }
    })
    .sort((a, b) => a.day.localeCompare(b.day))

  const hourAgg: Record<number, number> = {}
  for (const r of perDay) {
    hourAgg[r.peakHour] = (hourAgg[r.peakHour] || 0) + r.peakTokens
  }
  const aggregatedPeakHour =
    Object.keys(hourAgg).length === 0
      ? 0
      : Number(
          Object.keys(hourAgg).reduce((best, cur) =>
            (hourAgg[Number(cur)] ?? 0) > (hourAgg[Number(best)] ?? 0) ? cur : best
          )
        )

  return { perDay, aggregatedPeakHour }
}

async function getTopModels(limit = 10): Promise<ModelTotals[]> {
  const rows = await prisma.tokenUsage.groupBy({
    by: ['model'],
    _sum: { totalTokens: true },
    _count: { _all: true },
    orderBy: { _sum: { totalTokens: 'desc' } },
    take: limit,
  })
  return rows.map(r => ({
    model: r.model ?? 'unknown',
    totalTokens: r._sum.totalTokens ?? 0,
    count: r._count._all,
  }))
}

async function getTokensPerUser(limit = 50): Promise<UserTotals[]> {
  const rows = await prisma.tokenUsage.groupBy({
    by: ['userId'],
    where: { userId: { not: null } },
    _sum: { totalTokens: true },
    _count: { _all: true },
    orderBy: { _sum: { totalTokens: 'desc' } },
    take: limit,
  })
  return rows.map(r => ({
    userId: r.userId,
    totalTokens: r._sum.totalTokens ?? 0,
    count: r._count._all,
  }))
}

export type ToolCallStat = { toolName: string; count: number }

/**
 * Invocation count per tool, most used first. Tool invocations are stored as a JSONB array of
 * `{ toolName, ... }` objects in `messages.tool_invocations` (see `saveMessage` in lib/db.ts);
 * the array is unnested and grouped in the database so only the per-tool totals come back.
 * Non-array values and entries without a string `toolName` are skipped (mirrors `readToolInvocations`).
 */
export async function getToolCallStats(limit = 50): Promise<ToolCallStat[]> {
  const rawRows: unknown = await prisma.$queryRaw`
    SELECT "inv"->>'toolName' AS "toolName", count(*) AS "count"
    FROM (
      SELECT jsonb_array_elements(
        CASE WHEN jsonb_typeof("tool_invocations") = 'array'
          THEN "tool_invocations"
          ELSE '[]'::JSONB
        END
      ) AS "inv"
      FROM "messages"
      WHERE "tool_invocations" IS NOT NULL
    ) AS "invocations"
    WHERE jsonb_typeof("inv"->'toolName') = 'string' AND "inv"->>'toolName' <> ''
    GROUP BY "toolName"
    ORDER BY "count" DESC, "toolName" ASC
    LIMIT ${limit}
  `
  return z.array(z.object({ toolName: z.string(), count: sqlNumber })).parse(rawRows)
}

export async function getDetailedUsageStats() {
  const [hours, topModels, tokensPerUser, toolCallStats] = await Promise.all([
    getHourlyStats(),
    getTopModels(10),
    getTokensPerUser(25),
    getToolCallStats(),
  ])
  return { ...hours, topModels, tokensPerUser, toolCallStats }
}
