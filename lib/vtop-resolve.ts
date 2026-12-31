import { generateText, Output } from 'ai'
import { z } from 'zod'
import { languageModel, providerOptions } from './ai'
import { saveTokenUsage } from './db'
import { modelRegistry } from './model-registry'
import { taskPrompt } from './prompts'
import { normalizeTokenUsage } from './token-usage'
import type { VtopOption } from './vtop-schema'

export const identity = (o: VtopOption) =>
  JSON.stringify([o.label, o.description ?? '', Object.entries(o.values ?? {}).sort()])

const answer = z.object({ rows: z.array(z.int()), sure: z.boolean() })
type Question = {
  userId: string
  list: string
  rows: VtopOption[]
  several?: boolean
  wanted: object
  signal?: AbortSignal
}

export async function chooseRows({ userId, list, rows, several, wanted, signal }: Question) {
  try {
    const { output, usage } = await generateText({
      model: await languageModel('matching'),
      providerOptions: await providerOptions('matching'),
      ...taskPrompt('match', {
        wanted,
        list,
        several: !!several,
        rows: rows.map(({ label, description, values }, row) => ({
          row,
          label,
          description,
          ...values,
        })),
      }),
      output: Output.object({ schema: answer }),
      maxOutputTokens: 4000,
      abortSignal: signal,
    })
    await saveTokenUsage({
      userId,
      model: modelRegistry.matching.modelId,
      ...normalizeTokenUsage(usage),
      meta: { type: 'matching' },
    })
    return {
      sure: output.sure,
      rows: [...new Set(output.rows)].flatMap(row => rows[row] ?? []),
    }
  } catch (error) {
    signal?.throwIfAborted()
    console.error('could not match rows', error instanceof Error ? error.name : '')
    return null
  }
}
