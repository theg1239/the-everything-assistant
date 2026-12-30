import { wrapLanguageModel, type LanguageModelMiddleware } from 'ai'
import { auth } from './auth'
import { modelUploadUrl, uploadPath } from './upload-access'
import { createAnthropic } from '@ai-sdk/anthropic'
import { createOpenAI } from '@ai-sdk/openai'
import {
  DECISION_MODEL,
  modelRegistry,
  type LanguageRole,
  type ModelConfig,
} from './model-registry'

export const openai = createOpenAI()
const anthropic = createAnthropic()

// Grant access at the provider boundary so neither stored messages nor shares contain bearer URLs.
const grantUploads: LanguageModelMiddleware = {
  async transformParams({ params }) {
    let userId: string | undefined
    for (const message of params.prompt) {
      if (message.role !== 'user') continue
      for (const part of message.content) {
        if (
          part.type !== 'file' ||
          part.data.type !== 'url' ||
          part.data.url.pathname !== uploadPath
        )
          continue
        userId ??= (await auth())?.user.id
        if (!userId) throw new Error('Sign in to attach files')
        part.data = { type: 'url', url: modelUploadUrl(part.data.url, userId) }
      }
    }
    return params
  },
}

export const languageModel = (role: LanguageRole) => {
  const { provider, modelId } = modelRegistry[role]
  const model = provider === 'anthropic' ? anthropic(modelId) : openai(modelId)
  return wrapLanguageModel({ model, middleware: grantUploads })
}
export const decisionModel = () => openai.decisionModel(DECISION_MODEL)

type Options = {
  openai?: { store: false; reasoningEffort: ModelConfig['effort']; promptCacheKey: string }
  anthropic?: {
    effort: Exclude<ModelConfig['effort'], 'none'>
    cacheControl: { type: 'ephemeral' }
    fallbacks: 'default'
  }
}

export function providerOptions(role: LanguageRole, effort = modelRegistry[role].effort): Options {
  if (modelRegistry[role].provider === 'anthropic')
    return {
      anthropic: {
        effort: effort === 'none' ? 'low' : effort,
        cacheControl: { type: 'ephemeral' },
        // A safety filter may stop a harmless question. Another Claude then answers it.
        fallbacks: 'default',
      },
    }
  return {
    openai: { store: false, reasoningEffort: effort, promptCacheKey: `tea:${role}` },
  }
}
