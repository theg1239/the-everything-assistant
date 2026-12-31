import { answerText } from '@/lib/answers/parse'
import 'server-only'
import { taskPrompt } from '@/lib/prompts'

import { auth } from '@/lib/auth'
import { generateText } from 'ai'
import { languageModel, providerOptions } from '@/lib/ai'
import { enforceUserRateLimit } from '@/lib/user-rate-limiter'

type RecentMessage = { role: 'user' | 'assistant'; content: string }

export async function getAutocompleteSuggestion(
  input: {
    partial: string
    recentMessages?: RecentMessage[]
  },
  signal: AbortSignal
): Promise<string | null> {
  const session = await auth()
  const userId = session?.user?.id

  if (!userId) return null

  const trimmed = (input?.partial || '').trim()
  if (trimmed.length < 6) return ''

  if (/[.!?]\s*$/.test(trimmed)) return ''

  const words = trimmed.split(/\s+/).slice(-120)
  const lastWord = words.at(-1)!

  const recentContext = (input.recentMessages || [])
    .filter(m => m && (m.role === 'user' || m.role === 'assistant'))
    .slice(-6)
    .map(m => {
      const text = m.role === 'assistant' ? answerText(m.content || '') : m.content
      const normalized = (text || '').replace(/\s+/g, ' ').trim().slice(0, 240)
      const label = m.role === 'assistant' ? 'assistant' : 'student'
      return `${label}: ${normalized}`
    })
    .join('\n')

  try {
    signal.throwIfAborted()
    await enforceUserRateLimit(userId)
    signal.throwIfAborted()
    const result = await generateText({
      model: await languageModel('chatAutocomplete'),
      abortSignal: signal,
      maxRetries: 0,
      providerOptions: await providerOptions('chatAutocomplete'),
      ...taskPrompt('autocomplete', {
        recentContext,
        message: words.join(' '),
        lastWord,
      }),
      maxOutputTokens: 24,
    })

    const text = result.text.replace(/\s+/g, ' ').trim()
    return text.toLowerCase().startsWith(lastWord.toLowerCase()) ? text.slice(lastWord.length) : ''
  } catch (error) {
    if (!signal.aborted) console.error('[autocomplete] failed to generate suggestion', error)
    return ''
  }
}
