import { generateText } from 'ai'
import { saveTokenUsage } from '@/lib/db'
import { modelIds } from '@/lib/model-registry'
import { normalizeTokenUsage } from '@/lib/token-usage'
import { defaultProviderOptions, languageModel } from '@/lib/ai'
import { getCurrentVITContext } from '@/lib/data/context-integration'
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

    // Build conversation context from history
    let contextPrompt = ''
    
    if (conversationHistory && conversationHistory.length > 0) {
      contextPrompt = 'RECENT CONVERSATION:\n'
      for (const msg of conversationHistory) {
        const role = msg.role === 'user' ? 'User' : 'Assistant'
        contextPrompt += `${role}: ${msg.content}\n`
      }
      contextPrompt += '\n'
    } else if (userMessage) {
      contextPrompt = `User asked: "${userMessage}"\nAssistant replied: "${assistantMessage}"\n\n`
    } else {
      contextPrompt = `Assistant message: "${assistantMessage}"\n\n`
    }

    const currentVITInfo = getCurrentVITContext()

    const prompt = `You are a VIT assistant that suggests clickable follow-up buttons to the student. These will appear directly to the user; each line must be phrased as a user query they would tap, not as instructions to them.

IMPORTANT: Generate follow-up questions that are SPECIFICALLY relevant to the ongoing conversation. Do NOT generate generic questions - they MUST relate directly to what was just discussed.

${contextPrompt}
YOUR AVAILABLE CAPABILITIES (what you can actually answer):

VTOP DATA ACCESS:
- Student profile information (name, reg no, branch, year)
- Marks and detailed assessment scores for all subjects
- Semester-wise grades and CGPA calculations
- Attendance percentage for all subjects with breakdown
- Current semester timetable and class schedules
- Fee payment receipts and transaction history
- Hostel allotment and accommodation details
- Library dues and book status
- Exam schedules and seating arrangements
- Course materials and faculty information download
- Digital assignments and project submissions
- Night slip records and leave applications

REAL-TIME VIT INFORMATION:
- Current academic calendar and semester dates
- Exam schedules (CAT-1, CAT-2, FAT dates)
- Working Saturdays and holiday calendar
- Important deadlines and registration dates
- Latest campus events and announcements
- Current semester status and what's happening now

ACADEMIC RESOURCES:
- Past exam papers and study materials
- Faculty information and contact details
- Course syllabi and curriculum details
- Placement statistics and company information
- Campus facilities (mess menus, sports, library)
- Research opportunities and project guidance

KNOWLEDGE BASE ACCESS:
- Academic help and study strategies
- Programming solutions and examples
- Career guidance and interview preparation
- VIT-specific experiences and tips

WHAT YOU CANNOT DO:
- Access personal data outside VTOP
- Provide real-time updates on non-VIT events
- Answer questions unrelated to VIT student life
- Generate content not based on VIT context
- Provide medical or legal advice
- Make decisions for the user
- You do not know what courses a faculty teaches currently

CURRENT VIT CONTEXT:
${currentVITInfo}

Generate exactly 3 follow-up questions that:
1. DIRECTLY continue or expand on the specific topic just discussed
2. Reference specific details mentioned in the conversation (course names, subjects, dates, etc.)
3. Are natural next questions someone would ask after this exact exchange
4. Are concise (under 12 words each)
5. Use natural, conversational language (lowercase)
6. Read as the user speaking/asking; no instructions or meta text

DO NOT generate generic questions like "tell me more" or "what else can you do". Each question must be specifically tied to the conversation content.

Output exactly 3 questions, one per line, without numbering or bullet points.`

    await enforceUserRateLimit(userId)
    const result = await generateText({
      model: languageModel('followUps'),
      prompt,
      maxOutputTokens: 150,
      providerOptions: defaultProviderOptions,
    })

    await saveTokenUsage({
      userId,
      model: modelIds.followUps,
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
          .toLowerCase()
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
