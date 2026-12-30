import { taskPrompt } from '@/lib/prompts'
import { generateText } from 'ai'

import { languageModel, providerOptions } from '@/lib/ai'
import { extractTitleFromContent } from '@/lib/utils'

const TITLE_TIMEOUT_MS = 5000

export async function generateChatTitle(
  userMessage: string,
  signal?: AbortSignal
): Promise<string> {
  try {
    // A message this short is already a usable title; no LLM call needed.
    if (userMessage.trim().length < 10) {
      return extractTitleFromContent(userMessage)
    }

    const result = await generateText({
      model: await languageModel('chatTitle'),
      providerOptions: await providerOptions('chatTitle'),
      abortSignal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(TITLE_TIMEOUT_MS)])
        : AbortSignal.timeout(TITLE_TIMEOUT_MS),
      ...taskPrompt('title', { user: userMessage }),
      maxOutputTokens: 50,
    })

    const cleanTitle = result.text.trim().replace(/^['"]|['"]$/g, '')

    if (cleanTitle && cleanTitle.length <= 60 && cleanTitle.length >= 3) {
      return cleanTitle
    }

    return extractTitleFromContent(userMessage)
  } catch (error) {
    console.error(
      'Title generation failed:',
      error instanceof Error ? error.message : String(error)
    )
    return extractTitleFromContent(userMessage)
  }
}
