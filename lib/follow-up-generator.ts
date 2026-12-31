import { generateText, Output } from 'ai'
import { z } from 'zod'
import { answerText } from '@/lib/answers/parse'
import { readCampus } from '@/lib/campus/store'
import { indiaDay } from '@/lib/campus/time'
import { termNow } from '@/lib/data/academic-calendar'
import { taskPrompt } from '@/lib/prompts'
import { languageModel, providerOptions } from '@/lib/ai'
import { saveTokenUsage } from '@/lib/db'
import { modelRegistry } from '@/lib/model-registry'
import { normalizeTokenUsage } from '@/lib/token-usage'
import { enforceHintLimit } from '@/lib/user-rate-limiter'

type ConversationMessage = {
  role: 'user' | 'assistant'
  content: string
}

const ideas = z.object({
  messages: z.array(z.object({ message: z.string(), reply: z.string(), known: z.boolean() })),
})

export async function generateFollowUpSuggestions(
  userId: string,
  assistantMessage: string,
  userMessage?: string,
  conversationHistory?: ConversationMessage[],
  shown?: string
): Promise<string[]> {
  try {
    await enforceHintLimit(userId)
    const { courses, linked } = await readCampus(userId)
    const result = await generateText({
      model: await languageModel('followUps'),
      ...taskPrompt('followUp', {
        earlier: conversationHistory?.slice(-6).map(({ role, content }) => ({
          role,
          content: (role === 'assistant' ? answerText(content, false) : content).slice(0, 1500),
        })),
        student: userMessage,
        answer: answerText(assistantMessage, false),
        cards: shown || undefined,
        records: linked
          ? undefined
          : 'VTOP is not linked, so none of their own records can be opened',
        courses: courses.map(({ code, title, faculty }) => [code, title, faculty].join(' · ')),
        calendar: termNow(indiaDay(new Date())),
      }),
      output: Output.object({ schema: ideas }),
      maxOutputTokens: 1000,
      providerOptions: await providerOptions('followUps'),
    })

    await saveTokenUsage({
      userId,
      model: modelRegistry.followUps.modelId,
      ...normalizeTokenUsage(result.usage),
      meta: { type: 'suggestions' },
    })
    const fresh = result.output.messages.filter(({ known }) => !known)
    return [...new Set(fresh.map(({ message }) => message))].slice(0, 3)
  } catch (error) {
    console.error('Error generating follow-up suggestions:', error)
    return []
  }
}
