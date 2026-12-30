export type ModelProvider = 'openai'

const small = { provider: 'openai', modelId: 'gpt-6-luna', reasoningEffort: 'none' } as const
const embedding = { provider: 'openai', modelId: 'text-embedding-3-large' } as const

export const modelRegistry = {
  chat: { provider: 'openai', modelId: 'gpt-6.1-terra', reasoningEffort: 'none' },
  thinkHarder: { provider: 'openai', modelId: 'gpt-6.2-sol', reasoningEffort: 'medium' },
  decision: small,
  chatTitle: small,
  chatAutocomplete: small,
  followUps: small,
  placementFormatter: small,
  hubVtop: small,
  vtopParser: small,
  embedding,
  knowledgeEmbedding: embedding,
} as const

export type ModelKey = keyof typeof modelRegistry
export type LanguageRole = Exclude<ModelKey, 'decision' | 'embedding' | 'knowledgeEmbedding'>
export const getModelConfig = <K extends ModelKey>(key: K) => modelRegistry[key]
