'use server'

import * as z from 'zod'
import { getAccessStore } from '@/lib/access-store'
import { runAction, type Result } from '@/lib/action'
import { openai } from '@/lib/ai'
import { getRagPool } from '@/lib/knowledge-tools'
import { prisma } from '@/lib/prisma'
import { learnThreads, tipThread } from '@/lib/student-notes/learn'

const answer = z.strictObject({
  claim: z.string().trim().min(1).max(200),
  correction: z.string().trim().min(3).max(600).nullable(),
})

export async function answerTip(input: z.input<typeof answer>): Promise<Result<null>> {
  return runAction(
    {
      role: 'user',
      schema: answer,
      limit: async userId => {
        const store = getAccessStore()
        if (!store) return { ok: false, code: 'unavailable' }
        const room = await store
          .getByName(`tip:${userId}`)
          .consumeWindow({ max: 10, windowSeconds: 86400 })
        return room ? null : { ok: false, code: 'limited' }
      },
    },
    input,
    async ({ id: userId }, { claim, correction }) => {
      await prisma.studentTip.upsert({
        where: { userId_claim: { userId, claim } },
        create: { userId, claim, correction },
        update: { correction, createdAt: new Date() },
      })
      return { ok: true, data: null }
    }
  )
}

const admin = { role: 'admin' as const, schema: z.string().min(1).max(128), limit: null }

export async function keepTip(id: string): Promise<Result<string[]>> {
  return runAction(admin, id, async (_, id) => {
    const tip = await prisma.studentTip.findUnique({ where: { id } })
    if (!tip) return { ok: false, code: 'not_found' }
    const notes = await learnThreads(
      openai,
      await getRagPool(),
      [tipThread(tip)],
      AbortSignal.timeout(60_000)
    )
    await prisma.studentTip.deleteMany({ where: { id } })
    return { ok: true, data: notes.map(note => note.claim) }
  })
}

export async function dropTip(id: string): Promise<Result<null>> {
  return runAction(admin, id, async (_, id) => {
    await prisma.studentTip.deleteMany({ where: { id } })
    return { ok: true, data: null }
  })
}
