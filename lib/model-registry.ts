export type ModelProvider = 'openai' | 'anthropic'

/** `effort` is how long the model may think. Claude always thinks a little, so its lowest is low. */
export type ModelConfig =
  | { provider: 'openai'; modelId: string; effort: 'none' | 'low' | 'medium' | 'high' }
  | { provider: 'anthropic'; modelId: string; effort: 'low' | 'medium' | 'high' }

const small: ModelConfig = { provider: 'openai', modelId: 'gpt-6-luna', effort: 'none' }

/** Which model does what. Changing a line here is all it takes to switch one. */
export const modelRegistry = {
  chat: { provider: 'openai', modelId: 'gpt-6.1-terra', effort: 'none' },
  /** Guests may search the web once with OpenAI's own tool, so this one stays there. */
  guestChat: { provider: 'openai', modelId: 'gpt-6.1-terra', effort: 'none' },
  thinkHarder: { provider: 'openai', modelId: 'gpt-6.2-sol', effort: 'medium' },
  hubWriter: { provider: 'anthropic', modelId: 'claude-sonnet-5-6', effort: 'medium' },
  chatTitle: small,
  chatAutocomplete: small,
  followUps: small,
  placementFormatter: small,
  hubVtop: small,
} satisfies Record<string, ModelConfig> as Record<LanguageRole, ModelConfig>

/** Only OpenAI has these two. */
export const DECISION_MODEL = 'gpt-6-luna'
export const EMBEDDING_MODEL = 'text-embedding-3-large'

export type LanguageRole =
  | 'chat'
  | 'guestChat'
  | 'thinkHarder'
  | 'hubWriter'
  | 'chatTitle'
  | 'chatAutocomplete'
  | 'followUps'
  | 'placementFormatter'
  | 'hubVtop'
