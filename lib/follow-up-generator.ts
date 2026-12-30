import { answerText } from '@/lib/answers/parse'
import { taskPrompt } from '@/lib/prompts'
import { generateText } from 'ai'
import { languageModel, providerOptions } from '@/lib/ai'
import { saveTokenUsage } from '@/lib/db'
import { modelRegistry } from '@/lib/model-registry'
import { normalizeTokenUsage } from '@/lib/token-usage'
import { followUpLines } from '@/lib/suggestions'
import { enforceUserRateLimit } from '@/lib/user-rate-limiter'

type ConversationMessage = {
  role: 'user' | 'assistant'
  content: string
}

/**
 * `userId` is the already-authenticated caller (used for rate limiting). Passed in rather than
 * re-read via `auth()`, which isn't memoised in route handlers (one more session lookup).
 */
export async function generateFollowUpSuggestions(
  userId: string,
  assistantMessage: string,
  userMessage?: string,
  conversationHistory?: ConversationMessage[]
): Promise<string[]> {
  try {
    await enforceUserRateLimit(userId)
    const result = await generateText({
      model: languageModel('followUps'),
      ...taskPrompt('followUp', {
        earlier: conversationHistory
          ?.slice(-6)
          .map(({ role, content }) => ({
            role,
            content: (role === 'assistant' ? answerText(content) : content).slice(0, 500),
          })),
        student: userMessage,
        answer: answerText(assistantMessage),
      }),
      maxOutputTokens: 150,
      providerOptions: providerOptions('followUps'),
    })

    await saveTokenUsage({
      userId,
      model: modelRegistry.followUps.modelId,
      ...normalizeTokenUsage(result.usage),
      meta: { type: 'suggestions' },
    })
    return followUpLines(result.text)
  } catch (error) {
    console.error('Error generating follow-up suggestions:', error)
    return []
  }
}
