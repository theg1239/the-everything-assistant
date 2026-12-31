export type ModelProvider = 'openai' | 'anthropic'

export type ModelConfig =
  | { provider: 'openai'; modelId: string; effort: 'none' | 'low' | 'medium' | 'high' }
  | { provider: 'anthropic'; modelId: string; effort: 'low' | 'medium' | 'high' }

const small: ModelConfig = { provider: 'openai', modelId: 'gpt-6-luna', effort: 'none' }

export const modelRegistry = {
  chat: { provider: 'openai', modelId: 'gpt-6.1-terra', effort: 'none' },
  guestChat: { provider: 'openai', modelId: 'gpt-6.1-terra', effort: 'none' },
  thinkHarder: { provider: 'openai', modelId: 'gpt-6.2-sol', effort: 'medium' },
  hubWriter: { provider: 'anthropic', modelId: 'claude-sonnet-5-6', effort: 'medium' },
  chatTitle: small,
  chatAutocomplete: small,
  followUps: { provider: 'openai', modelId: 'gpt-6.1-terra', effort: 'none' },
  matching: { provider: 'openai', modelId: 'gpt-6.1-terra', effort: 'none' },
} satisfies Record<string, ModelConfig> as Record<LanguageRole, ModelConfig>

export const EMBEDDING_MODEL = 'text-embedding-3-large'

export type LanguageRole =
  | 'chat'
  | 'guestChat'
  | 'thinkHarder'
  | 'hubWriter'
  | 'chatTitle'
  | 'chatAutocomplete'
  | 'followUps'
  | 'matching'
