'use server'

import * as z from 'zod'
import { runAction } from '@/lib/action'
import { questionsFor } from '@/lib/campus/home'

export async function readHomeQuestions() {
  return runAction(
    { role: 'user', schema: z.undefined(), limit: null },
    undefined,
    async actor => ({
      ok: true,
      data: await questionsFor(actor.id),
    })
  )
}
