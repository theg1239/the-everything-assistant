import { createOpenAI } from '@ai-sdk/openai'
import type { ProviderOptions } from '@ai-sdk/provider-utils'
import { modelIds, type ModelKey } from './model-registry'

// Use HTTP streaming so no WebSocket belongs to a previous Worker request.
export const openai = createOpenAI()

/** Language model for a registry role, e.g. `languageModel('chatTitle')`. */
export const languageModel = (key: ModelKey) => openai(modelIds[key])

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

export const decisionModel = (modelId: string = process.env.DECISION_MODEL_ID || DEFAULT_DECISION_MODEL_ID) =>
  openai.decisionModel(modelId)
