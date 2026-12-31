import { NextRequest, NextResponse } from 'next/server'
import { generateFollowUpSuggestions } from '@/lib/follow-up-generator'
import { auth } from '@/lib/auth'
import * as z from 'zod'

const messageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().max(500),
})

const suggestionRequestSchema = z.object({
  assistantMessage: z.string().min(1).max(8000),
  userMessage: z.string().max(4000).optional(),
  shown: z.string().max(10_000).optional(),
  conversationHistory: z.array(messageSchema).max(6).optional(),
})

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const length = Number(request.headers.get('content-length'))
    if (!Number.isSafeInteger(length) || length < 1 || length > 128 * 1024) {
      return NextResponse.json({ error: 'Invalid suggestion request size' }, { status: 413 })
    }
    const rawBody: unknown = await request.json().catch(() => null)
    const parsedBody = suggestionRequestSchema.safeParse(rawBody)
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: 'Invalid suggestion request' },
        { status: 400 }
      )
    }
    const { assistantMessage, userMessage, conversationHistory, shown } = parsedBody.data

    const suggestions = await generateFollowUpSuggestions(
      session.user.id,
      assistantMessage,
      userMessage,
      conversationHistory,
      shown
    )

    return NextResponse.json({ suggestions })
  } catch (error) {
    console.error('Error in follow-up suggestions API:', error)
    return NextResponse.json({ error: 'Failed to generate suggestions' }, { status: 500 })
  }
}
