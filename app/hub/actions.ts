'use server'

import { z } from 'zod'
import { runAction } from '@/lib/action'
import { recordHubOpen } from '@/lib/dream/activity'
import { readCampus } from '@/lib/campus/store'
import { prisma } from '@/lib/prisma'
import { getPreferences } from '@/lib/preferences'

const user = { role: 'user', limit: null } as const

export async function openStudyHub() {
  return runAction({ ...user, schema: z.undefined() }, undefined, async ({ id }) => {
    const [state, prefs] = await Promise.all([readCampus(id), getPreferences(id)])
    return {
      ok: true,
      data: {
        state,
        now: Date.now(),
        overnight: prefs?.dailyBriefing?.overnight === true,
        wish: prefs?.dailyBriefing?.wish ?? '',
      },
    }
  })
}

const pageId = z.string().min(1).max(128)

export async function renameKeptPage(id: string, title: string) {
  return runAction(
    { ...user, schema: z.strictObject({ id: pageId, title: z.string().trim().min(1).max(120) }) },
    { id, title },
    async (actor, input) => {
      const updated = await prisma.hubPage.updateMany({
        where: { id: input.id, userId: actor.id, key: { not: 'today' }, retiredAt: null },
        data: { title: input.title },
      })
      return updated.count ? { ok: true, data: null } : { ok: false, code: 'not_found' }
    }
  )
}

// removePage retires every version of a key together. Leave earlier undos retired.
export async function restoreKeptPage(id: string) {
  return runAction({ ...user, schema: pageId }, id, async ({ id: userId }, id) =>
    prisma.$transaction(async tx => {
      const row = await tx.hubPage.findFirst({
        where: { userId, id, key: { not: 'today' } },
        select: { key: true, retiredAt: true },
      })
      if (!row?.retiredAt) return { ok: false, code: 'not_found' } as const
      if (await tx.hubPage.findFirst({ where: { userId, key: row.key, retiredAt: null } }))
        return { ok: false, code: 'conflict' } as const
      await tx.hubPage.updateMany({
        where: { userId, key: row.key, retiredAt: row.retiredAt },
        data: { retiredAt: null },
      })
      return { ok: true, data: null } as const
    })
  )
}

export async function noteVisit() {
  return runAction({ ...user, schema: z.undefined() }, undefined, async ({ id }) => {
    await recordHubOpen(id)
    return { ok: true, data: null }
  })
}
