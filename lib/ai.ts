import { wrapLanguageModel } from 'ai'
import { auth } from './auth'
import { modelUploadUrl, uploadPath } from './upload-access'
import { createOpenAI } from '@ai-sdk/openai'
import type { ProviderOptions } from '@ai-sdk/provider-utils'
import { modelIds, type ModelKey } from './model-registry'

// Use HTTP streaming so no WebSocket belongs to a previous Worker request.
const provider = createOpenAI()

// Grant access at the provider boundary so neither stored messages nor shares contain bearer URLs.
export const openai = Object.assign(
  (modelId: string) =>
    wrapLanguageModel({
      model: provider(modelId),
      middleware: {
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
      },
    }),
  provider
)

/** Language model for a registry role, e.g. `languageModel('chatTitle')`. */
export const languageModel = (key: ModelKey) => provider(modelIds[key])

export type EmbeddingModelKey = Extract<ModelKey, 'embedding' | 'knowledgeEmbedding'>

/** Embedding model for a registry role (defaults to the general embedding model). */
export const embeddingModel = (key: EmbeddingModelKey = 'embedding') =>
  openai.embeddingModel(modelIds[key])

export const DEFAULT_IMAGE_MODEL_ID = 'gpt-image-2'

export const imageModel = (modelId: string = DEFAULT_IMAGE_MODEL_ID) => openai.image(modelId)

/**
 * Provider options shared by every call. Reasoning is off unless a route opts
 * in by spreading its own `openai` options over these. `store: false` keeps
 * student data out of OpenAI's response storage, which is on by default.
 */
export const defaultProviderOptions = {
  openai: { reasoningEffort: 'none', store: false },
} satisfies ProviderOptions

/**
 * OpenAI Decisions API model (`/v1/decisions`, about 10x faster than a Responses call) for
 * narrow judgements: pick one of N options, yes/no, ordered scores. Never a replacement for
 * the chat model. See lib/decisions.ts.
 */
export const DEFAULT_DECISION_MODEL_ID = 'gpt-6-luna'

export const decisionModel = (
  modelId: string = process.env.DECISION_MODEL_ID || DEFAULT_DECISION_MODEL_ID
) => openai.decisionModel(modelId)
