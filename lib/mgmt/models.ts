import { generateText } from 'ai'
import * as z from 'zod'
import { modelFrom, optionsFor } from '@/lib/ai'
import type { LanguageRole, ModelConfig, ModelProvider } from '@/lib/model-registry'

const listed = z.object({ data: z.array(z.object({ id: z.string() })) })
const chatModel = /^(gpt-\d|claude-)/
const otherKind = /audio|realtime|image|transcribe|tts|search|embedding|instruct|codex|moderation/

const sources: Record<ModelProvider, () => { url: string; headers: Record<string, string> }> = {
  openai: () => ({
    url: (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1') + '/models',
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
  }),
  anthropic: () => ({
    url: 'https://api.anthropic.com/v1/models?limit=100',
    headers: {
      'x-api-key': process.env.ANTHROPIC_API_KEY ?? '',
      'anthropic-version': '2023-06-01',
    },
  }),
}

async function listFrom(provider: ModelProvider) {
  try {
    const { url, headers } = sources[provider]()
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(8_000) })
    if (!response.ok) return []
    return listed
      .parse(await response.json())
      .data.map(({ id }) => id)
      .filter(id => chatModel.test(id) && !otherKind.test(id) && !/\d{4}-?\d{2}-?\d{2}$/.test(id))
      .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
  } catch {
    return []
  }
}

export async function listModels(): Promise<Record<ModelProvider, string[]>> {
  const [openai, anthropic] = await Promise.all([listFrom('openai'), listFrom('anthropic')])
  return { openai, anthropic }
}

export async function modelAnswers(role: LanguageRole, config: ModelConfig) {
  try {
    const { text } = await generateText({
      model: modelFrom(config),
      providerOptions: optionsFor(config, role),
      prompt: 'Reply with the single word ready.',
      maxOutputTokens: 1000,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(25_000),
    })
    return !!text.trim()
  } catch (error) {
    console.error('[mgmt] a model did not answer', error instanceof Error ? error.name : '')
    return false
  }
}
