import { createOpenAI } from '@ai-sdk/openai'
import { modelRegistry, type LanguageRole } from './model-registry'

export const openai = createOpenAI()
export const languageModel = (role: LanguageRole) => openai(modelRegistry[role].modelId)
export const decisionModel = () => openai.decisionModel(modelRegistry.decision.modelId)

export function providerOptions(role: LanguageRole) {
  return {
    openai: {
      store: false,
      reasoningEffort: modelRegistry[role].reasoningEffort,
      promptCacheKey: `tea:${role}`,
    },
  }
}

export const defaultProviderOptions = providerOptions('chat')
