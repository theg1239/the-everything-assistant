'use server'

import { runAction, type Result } from '@/lib/action'
import { z } from 'zod'
import { getAccessStore } from '@/lib/access-store'
import { prisma } from '@/lib/prisma'
import { mergePreferences } from '@/lib/preferences'
import {
  latest,
  markChangesSchema,
  marksSchema,
  pageView,
  rewrite,
  savedMarks,
  undoMemory,
} from '@/lib/dream/pages'
import { applyMarks, type MarkChanges } from '@/lib/dream/marks'
import type { HubPage } from '@/lib/campus/types'

export type RewriteEvent =
  { type: 'draft'; body: string } | { type: 'done'; page: HubPage } | { type: 'error' }

const id = z.string().trim().min(1).max(128)
const wishText = z.string().trim().max(1200)
const spec = (writing = false) => ({
  role: 'user' as const,
  limit: async (userId: string) => {
    const store = getAccessStore()
    if (!store) return { ok: false, code: 'unavailable' } as const
    const count = await store
      .getByName(`hub-${writing ? 'rewrite' : 'edit'}:${userId}`)
      .consumeWindow(writing ? { max: 8, windowSeconds: 3600 } : { max: 100, windowSeconds: 60 })
    return count ? null : ({ ok: false, code: 'limited' } as const)
  },
})
const saved = { ok: true, data: null } as const
const missing = { ok: false, code: 'not_found' } as const

// Pass null for a new page. Each draft replaces the previous one.
export async function rewritePage(
  key: string | null,
  wish: string
): Promise<Result<ReadableStream<RewriteEvent>>> {
  return runAction(
    { ...spec(true), schema: z.strictObject({ key: id.nullable(), wish: wishText.min(1) }) },
    { key, wish },
    async (actor, input) => {
      const cancel = new AbortController()
      const data = new ReadableStream<RewriteEvent>({
        async start(controller) {
          try {
            const page = await rewrite(
              actor.id,
              input.key,
              input.wish,
              body => controller.enqueue({ type: 'draft', body }),
              cancel.signal
            )
            controller.enqueue(page ? { type: 'done', page } : { type: 'error' })
          } catch {
            if (!cancel.signal.aborted) controller.enqueue({ type: 'error' })
          } finally {
            if (!cancel.signal.aborted) controller.close()
          }
        },
        cancel() {
          cancel.abort()
        },
      })
      return { ok: true, data }
    }
  )
}

export async function savePageMarks(pageId: string, changes: MarkChanges): Promise<Result<null>> {
  return runAction(
    { ...spec(), schema: z.strictObject({ pageId: id, changes: markChangesSchema }) },
    { pageId, changes },
    async ({ id: userId }, input) => {
      const where = { userId, id: input.pageId, retiredAt: null }
      for (let attempt = 0; attempt < 3; attempt++) {
        const row = await prisma.hubPage.findFirst({ where, select: { marks: true } })
        if (!row) return missing
        const current = savedMarks.parse(row.marks)
        const next = marksSchema.safeParse(applyMarks(current, input.changes))
        if (!next.success) return { ok: false, code: 'invalid' }
        // If another tab saved first, apply just this edit to its newer marks.
        const result = await prisma.hubPage.updateMany({
          where: { ...where, marks: { equals: row.marks ?? {} } },
          data: { marks: next.data },
        })
        if (result.count) return saved
      }
      return { ok: false, code: 'conflict' }
    }
  )
}

export async function undoPage(pageId: string): Promise<Result<HubPage | null>> {
  return runAction({ ...spec(), schema: id }, pageId, async ({ id: userId }, id) =>
    prisma.$transaction(async tx => {
      const row = await tx.hubPage.findFirst({ where: { userId, id, retiredAt: null } })
      if (!row) return missing
      if ((await latest(tx, userId, row.key))?.id !== id)
        return { ok: false, code: 'conflict' } as const
      await tx.hubPage.update({ where: { userId, id }, data: { retiredAt: new Date() } })
      const previous = await latest(tx, userId, row.key)
      return { ok: true, data: previous ? pageView(previous) : null } as const
    })
  )
}

export async function removePage(key: string): Promise<Result<null>> {
  return runAction(
    { ...spec(), schema: id.refine(value => value !== 'today') },
    key,
    async ({ id: userId }, key) => {
      const result = await prisma.hubPage.updateMany({
        where: { userId, key, retiredAt: null },
        data: { retiredAt: new Date() },
      })
      return result.count ? saved : missing
    }
  )
}

export async function undoLearned(memoryId: string): Promise<Result<null>> {
  return runAction({ ...spec(), schema: id }, memoryId, async (actor, id) =>
    (await undoMemory(actor.id, id)) ? saved : missing
  )
}

export async function sendFeedback(vote: 'up' | 'down'): Promise<Result<null>> {
  return runAction(
    { ...spec(), schema: z.enum(['up', 'down']) },
    vote,
    async ({ id: userId }, feedback) => {
      const dream = await prisma.dream.findFirst({
        where: { userId, status: { in: ['ready', 'silent', 'claimed', 'sent', 'uncertain'] } },
        orderBy: { day: 'desc' },
        select: { id: true },
      })
      if (!dream) return missing
      await prisma.dream.update({ where: { userId, id: dream.id }, data: { feedback } })
      return saved
    }
  )
}

export async function setHubWish(wish: string): Promise<Result<null>> {
  return runAction({ ...spec(), schema: wishText }, wish, async (actor, wish) =>
    (await mergePreferences(actor.id, { dailyBriefing: { wish } })) ? saved : missing
  )
}
