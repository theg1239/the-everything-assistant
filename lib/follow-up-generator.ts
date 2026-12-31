import { answerText } from '@/lib/answers/parse'
import { indiaDay } from '@/lib/campus/time'
import { termNow } from '@/lib/data/academic-calendar'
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

export async function generateFollowUpSuggestions(
  userId: string,
  assistantMessage: string,
  userMessage?: string,
  conversationHistory?: ConversationMessage[],
  shown?: string
): Promise<string[]> {
  try {
    await enforceUserRateLimit(userId)
    const result = await generateText({
      model: await languageModel('followUps'),
      ...taskPrompt('followUp', {
        earlier: conversationHistory?.slice(-6).map(({ role, content }) => ({
          role,
          content: (role === 'assistant' ? answerText(content) : content).slice(0, 500),
        })),
        student: userMessage,
        answer: answerText(assistantMessage),
        cards: shown || undefined,
        calendar: termNow(indiaDay(new Date())),
      }),
      maxOutputTokens: 250,
      providerOptions: await providerOptions('followUps'),
    })

    await saveTokenUsage({
      userId,
      model: modelRegistry.followUps.modelId,
      ...normalizeTokenUsage(result.usage),
      meta: { type: 'suggestions' },
    })
    const asked = conversationHistory?.filter(m => m.role === 'user').map(m => m.content) ?? []
    return followUpLines(result.text, [
      ...asked,
      userMessage ?? '',
      shown ?? '',
      answerText(assistantMessage),
    ])
  } catch (error) {
    console.error('Error generating follow-up suggestions:', error)
    return []
  }
}
