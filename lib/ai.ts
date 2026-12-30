import { wrapLanguageModel, type LanguageModelMiddleware } from 'ai'
import { auth } from './auth'
import { modelUploadUrl, uploadPath } from './upload-access'
import { createOpenAI } from '@ai-sdk/openai'
import { modelRegistry, type LanguageRole } from './model-registry'

export const openai = createOpenAI()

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

export const languageModel = (role: LanguageRole) =>
  wrapLanguageModel({ model: openai(modelRegistry[role].modelId), middleware: grantUploads })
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
