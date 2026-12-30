import { generateText, Output } from 'ai'
import * as z from 'zod'
import { languageModel, providerOptions } from '@/lib/ai'
import { parseHubCommandResult } from '@/lib/hub/parsers'
import { taskPrompt } from '@/lib/prompts'
import { campusPart } from '@/lib/campus/normalize'
import { HUB_COMMANDS } from '@/types/hub'

const schema = z.object({
  success: z.boolean(),
  formatted_content: z.string(),
  structured_data: z.record(z.string(), z.unknown()).optional(),
  summary: z.string(),
})

export async function parseVTOPData(
  raw: Record<string, unknown>,
  command: string,
  user: string,
  abortSignal: AbortSignal
) {
  const known = HUB_COMMANDS.find(name => name === command)
  const parsed = known && parseHubCommandResult(known, raw)
  if (parsed) return { ...parsed, success: true }

  if (campusPart(command))
    return { success: false, formatted_content: '', structured_data: undefined, summary: '' }

  const options = providerOptions('vtopParser')
  const result = await generateText({
    model: languageModel('vtopParser'),
    providerOptions: { openai: { ...options.openai, strictJsonSchema: false } },
    output: Output.object({ schema }),
    ...taskPrompt('parser', { command, raw, user }),
    abortSignal,
    maxRetries: 1,
  })
  return result.output
}
