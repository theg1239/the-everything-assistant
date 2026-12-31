import 'server-only'
import { generateText, Output } from 'ai'
import { z } from 'zod'
import { languageModel, providerOptions } from '@/lib/ai'
import { termNow } from '@/lib/data/academic-calendar'
import { saveTokenUsage } from '@/lib/db'
import { kept } from '@/lib/kept'
import { modelRegistry } from '@/lib/model-registry'
import { indiaTime, taskPrompt } from '@/lib/prompts'
import { normalizeTokenUsage } from '@/lib/token-usage'
import { campusBrief } from './brief'
import { readCampus } from './store'
import { indiaDay } from './time'

const HOURS = 3 * 60 * 60
const ideas = z.object({ messages: z.array(z.string()) })

export async function homeQuestions(records: object | null, now: Date, userId?: string) {
  const { output, usage } = await generateText({
    model: await languageModel('followUps'),
    providerOptions: await providerOptions('followUps'),
    ...taskPrompt('home', {
      now: indiaTime(now),
      calendar: termNow(indiaDay(now)),
      records: records ?? undefined,
    }),
    output: Output.object({ schema: ideas }),
    maxOutputTokens: 300,
    abortSignal: AbortSignal.timeout(8000),
  })
  await saveTokenUsage({
    userId,
    model: modelRegistry.followUps.modelId,
    ...normalizeTokenUsage(usage),
    meta: { type: 'home' },
  })
  return output.messages.slice(0, 4)
}

export async function questionsFor(userId: string | undefined) {
  const now = new Date()
  const state = userId ? await readCampus(userId) : null
  const records = state?.linked ? campusBrief(state, now) : null
  const key = new URL('/_home', process.env.NEXT_PUBLIC_BASE_URL)
  key.searchParams.set(
    'v1',
    JSON.stringify([indiaDay(now), ...(records ? [userId, records.readAt] : [])])
  )
  return kept('home-questions', key.href, async () => ({
    data: await homeQuestions(records, now, userId),
    ttl: HOURS,
  }))
}
