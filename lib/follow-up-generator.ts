import { answerText } from '@/lib/answers/parse'
import { taskPrompt } from '@/lib/prompts'
import { generateText } from 'ai'
import { languageModel, providerOptions } from '@/lib/ai'
import { saveTokenUsage } from '@/lib/db'
import { getModelConfig } from '@/lib/model-registry'
import { normalizeTokenUsage } from '@/lib/token-usage'
import { descriptions } from './tool-descriptions'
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
        capabilities: Object.keys(descriptions),
        history: conversationHistory
          ?.slice(-6)
          .map(({ role, content }) => ({
            role,
            content: (role === 'assistant' ? answerText(content) : content).slice(0, 500),
          })),
        user: userMessage,
        answer: answerText(assistantMessage),
      }),
      maxOutputTokens: 150,
      providerOptions: providerOptions('followUps'),
    })

    await saveTokenUsage({
      userId,
      model: getModelConfig('followUps').modelId,
      ...normalizeTokenUsage(result.usage),
      meta: { type: 'suggestions' },
    })
    const suggestions = result.text
      .split('\n')
      .filter((line: string) => line.trim().length > 0)
      .map((line: string) =>
        line
          .trim()
          .replace(/^[-•*]\s*/, '')
          .replace(
            /^(?:What|Which|When|Where|Who|Why|How|Can|Could|Should|Will|Is|Are|Do|Does|Show|Tell|Give|Make|Help|Find|Explain|Compare|Plan)\b/,
            word => word.toLowerCase()
          )
      )
      .slice(0, 3)

    if (suggestions.length < 2 || suggestions.some((s: string) => s.length < 5)) {
      console.warn('Generated follow-up suggestions were malformed; returning none')
      return []
    }

    return suggestions
  } catch (error) {
    console.error('Error generating follow-up suggestions:', error)
    return []
  }
}
