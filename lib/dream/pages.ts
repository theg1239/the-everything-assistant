import { z } from 'zod'
import type { HubPage as Row, Prisma } from '@/prisma/generated/client'
import type { HubPage } from '../campus/types'
import { prisma } from '../prisma'
import { getPreferences, mergePreferences } from '../preferences'
import { readCampus } from '../campus/store'
import { context, reader } from './context'
import { writeDream } from './agent'

export const marksSchema = z
  .strictObject({
    answers: z.record(z.string().max(500), z.string().max(500)).default({}),
    ticks: z.record(z.string().max(500), z.boolean()),
    inputs: z.record(z.string().max(64), z.number().min(-1e12).max(1e12)),
  })
  .refine(
    m =>
      Object.keys(m.ticks).length <= 128 &&
      Object.keys(m.inputs).length <= 128 &&
      Object.keys(m.answers).length <= 64
  )

export function pageView(row: Row): HubPage {
  return {
    id: row.id,
    key: row.key,
    title: row.title,
    body: row.body,
    writtenBy: row.writtenBy === 'dream' ? 'dream' : 'student',
    marks: marksSchema.catch({ ticks: {}, inputs: {}, answers: {} }).parse(row.marks),
    createdAt: row.createdAt.toISOString(),
  }
}

export function latest(tx: Prisma.TransactionClient, userId: string, key: string) {
  return tx.hubPage.findFirst({
    where: { userId, key, retiredAt: null },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  })
}

export async function rewrite(
  userId: string,
  existing: string | null,
  wish: string,
  show: (body: string) => void,
  signal: AbortSignal
) {
  const key = existing ?? crypto.randomUUID()
  const [state, settings] = await Promise.all([readCampus(userId), getPreferences(userId)])
  const original = state.pages.find(p => p.key === key)
  if (existing && existing !== 'today' && !original) return null
  if (original) state.pages = [original, ...state.pages.filter(p => p !== original)]
  const evidence = await context(userId, state, new Date(), settings?.dailyBriefing?.wish ?? '')
  const result = await writeDream(evidence, reader(userId, evidence.day), {
    request: { key, wish, show },
    signal,
  })
  if (!result.ok || !result.pages[0]) return null
  signal.throwIfAborted()
  const draft = result.pages[0]
  const row = await prisma.$transaction(async tx => {
    const current = await latest(tx, userId, key)
    if (current?.id !== original?.id) return null
    return tx.hubPage.create({
      data: { ...draft, userId, wish, writtenBy: 'student', marks: pageViewMarks(current) },
    })
  })
  if (!row) return null
  if (result.wish) await mergePreferences(userId, { dailyBriefing: { wish: result.wish } })
  return pageView(row)
}

function pageViewMarks(row: Row | null) {
  return row ? pageView(row).marks : { ticks: {}, inputs: {}, answers: {} }
}

export async function undoMemory(userId: string, id: string) {
  return prisma.$transaction(async tx => {
    if ((await tx.memorySettings.findUnique({ where: { userId } }))?.isEnabled === false)
      return false
    const note = await tx.memory.findFirst({ where: { userId, id } })
    if (!note) return false
    if (note.retiredBy) {
      await tx.memory.update({ where: { id, userId }, data: { retiredAt: null, retiredBy: null } })
    } else if (note.dreamId && !note.retiredAt) {
      await tx.memory.delete({ where: { id, userId } })
    } else return false
    return true
  })
}
