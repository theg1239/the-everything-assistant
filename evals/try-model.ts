import type { LanguageModelUsage } from 'ai'
import { modelRegistry, type LanguageRole, type ModelConfig } from '../lib/model-registry'

/** Dollars per million tokens. */
const prices: Record<string, { input: number; cached: number; written: number; output: number }> = {
  'gpt-6.1-terra': { input: 1, cached: 0.05, written: 1, output: 5 },
  'gpt-6.2-sol': { input: 2, cached: 0.2, written: 2, output: 10 },
  'claude-sonnet-5-6': { input: 2, cached: 0.1, written: 2.5, output: 10 },
  'claude-opus-5-6': { input: 4, cached: 0.2, written: 5, output: 20 },
}

/** Lets an eval run a role on another model, for example `openai:gpt-6.2-sol:medium`. */
export function tryModel(role: LanguageRole, spec: string | undefined) {
  if (spec) {
    const [provider, modelId, effort] = spec.split(':')
    modelRegistry[role] = { provider, modelId, effort } as ModelConfig
  }
  return modelRegistry[role]
}

export function costUSD(role: LanguageRole, usage: LanguageModelUsage) {
  const price = prices[modelRegistry[role].modelId]
  if (!price) throw new Error('No price for ' + modelRegistry[role].modelId)
  const { cacheReadTokens: cached = 0, cacheWriteTokens: written = 0 } = usage.inputTokenDetails
  const fresh = (usage.inputTokens ?? 0) - cached - written
  return (
    (fresh * price.input +
      cached * price.cached +
      written * price.written +
      (usage.outputTokens ?? 0) * price.output) /
    1e6
  )
}
