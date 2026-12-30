import { createHash } from 'node:crypto'
import type { Prisma } from '@/prisma/generated/client'
import { idleLimit } from './activity'
import { isRecord } from '../json'
import { prisma } from '../prisma'
import { readSettings } from '../settings'
import { projectPreferences } from '../preferences'
import { atTime } from './context'
import { indiaClock, indiaDay } from '../campus/time'

export type Night = { userId: string; day: string; time: string }
export type Batch = { instances: { id: string; params: Night }[] }
export const instanceId = ({ userId, day }: Night) =>
  day + '-' + createHash('sha256').update(userId).digest('hex')

async function dailyCap() {
  const { features, limits } = await readSettings()
  return features.overnight ? limits.overnight : 0
}

export async function eligible(db: Prisma.TransactionClient, night: Night, now: Date) {
  const user = await db.user.findUnique({
    where: { id: night.userId },
    select: {
      preferences: true,
      email: true,
      vtopCredential: { select: { updatedAt: true } },
      campusSync: { select: { pausedAt: true } },
      memorySettings: { select: { isEnabled: true, autoSave: true } },
    },
  })
  if (!user?.vtopCredential || user.campusSync?.pausedAt) return null
  if ((await readSettings()).paused.includes(night.userId)) return null
  const settings = projectPreferences(user.preferences).dailyBriefing
  if (!settings?.overnight || settings.emailTime !== night.time) return null
  const opened = isRecord(user.preferences) && user.preferences.hubOpenedAt
  const last = typeof opened === 'string' ? Date.parse(opened) : 0
  if (Math.max(+user.vtopCredential.updatedAt, last || 0) < +now - idleLimit) return null
  return {
    email: settings.emailEnabled ? user.email : null,
    wish: settings.wish ?? '',
    memory: user.memorySettings,
  }
}

export async function reserve(night: Night, now: Date) {
  const cap = await dailyCap()
  if (!cap || indiaDay(now) !== night.day) return false
  const id = instanceId(night)
  return prisma.$transaction(
    async tx => {
      if (!(await eligible(tx, night, now))) return false
      const prior = await tx.dream.findUnique({ where: { id } })
      if (prior) return prior.status === 'running'
      if ((await tx.dream.count({ where: { day: night.day } })) >= cap) return false
      await tx.dream.create({ data: { id, userId: night.userId, day: night.day } })
      return true
    },
    { isolationLevel: 'Serializable' }
  )
}

export async function startDue(
  now: Date,
  workflow: { createBatch: (batch: Batch) => Promise<unknown> }
) {
  const cap = await dailyCap()
  if (!cap) return
  const end = new Date(+now + 105 * 60000)
  for (const day of new Set([indiaDay(now), indiaDay(end)])) {
    const room = cap - (await prisma.dream.count({ where: { day } }))
    if (room <= 0) continue
    const clock = (instant: Date) => indiaClock(instant).toISOString().slice(11, 16)
    const from = day === indiaDay(now) ? clock(now) : '00:00'
    const until = day === indiaDay(end) ? clock(end) : '23:59'
    const rows = await prisma.$queryRaw<{ userId: string; time: string }[]>`
      WITH candidates AS (
        SELECT u.id AS "userId", coalesce(u.preferences->'dailyBriefing'->>'emailTime',
          u.preferences->'dailyBriefing'->>'dismissTime', '07:30') AS "time"
        FROM users u JOIN vtop_credentials v ON v."userId" = u.id
        LEFT JOIN campus_syncs c ON c."userId" = u.id
        WHERE c."pausedAt" IS NULL AND u.preferences->'dailyBriefing'->>'overnight' = 'true'
          AND NOT EXISTS (SELECT 1 FROM dreams d WHERE d."userId" = u.id AND d.day = ${day})
          AND (v."updatedAt" >= ${new Date(+now - idleLimit)}
               OR u.preferences->>'hubOpenedAt' >= ${new Date(+now - idleLimit).toISOString()})
      )
      SELECT * FROM candidates WHERE "time" BETWEEN ${from} AND ${until}
      ORDER BY "time", "userId" LIMIT 500`
    const instances: Batch['instances'] = []
    for (const { userId, time } of rows) {
      const params = { userId, time, day }
      const id = instanceId(params)
      const lead = 75 + (parseInt(id.slice(-4), 16) % 31)
      const due = +atTime(day, time) - +now
      if (due >= 0 && due <= lead * 60000) instances.push({ id, params })
      if (instances.length >= Math.min(room, 100)) break
    }
    if (instances.length) await workflow.createBatch({ instances })
  }
}
