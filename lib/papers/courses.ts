import { generateText, Output } from 'ai'
import { z } from 'zod'
import { languageModel, providerOptions } from '@/lib/ai'
import { COURSE_MAP, searchCourseCatalog } from '@/lib/course-map'
import { saveTokenUsage } from '@/lib/db'
import { modelRegistry } from '@/lib/model-registry'
import { taskPrompt } from '@/lib/prompts'
import { normalizeTokenUsage } from '@/lib/token-usage'

const LIMIT = 25
const answer = z.object({ codes: z.array(z.string()) })
const catalogue = Object.entries(COURSE_MAP)
  .map(entry => entry.join(' '))
  .join('\n')

const settled = new Map<string, string[]>()

export async function coursesMeant(wanted: string, userId: string, signal?: AbortSignal) {
  const key = wanted.toLowerCase()
  const known = settled.get(key)
  if (known) return known
  try {
    const { instructions, prompt } = taskPrompt('courses', { wanted })
    const { output, usage } = await generateText({
      model: await languageModel('matching'),
      providerOptions: await providerOptions('matching'),
      instructions: `${instructions}\n\n${catalogue}`,
      prompt,
      output: Output.object({ schema: answer }),
      maxOutputTokens: 1000,
      abortSignal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(8000)])
        : AbortSignal.timeout(8000),
    })
    await saveTokenUsage({
      userId,
      model: modelRegistry.matching.modelId,
      ...normalizeTokenUsage(usage),
      meta: { type: 'courses' },
    })
    const codes = [...new Set(output.codes)]
      .filter(code => Object.hasOwn(COURSE_MAP, code))
      .slice(0, LIMIT)
    if (settled.size > 500) settled.clear()
    settled.set(key, codes)
    return codes
  } catch (error) {
    signal?.throwIfAborted()
    console.error('could not match courses', error instanceof Error ? error.name : '')
    return searchCourseCatalog(wanted, LIMIT).results.map(({ code }) => code)
  }
}
