'use server'

import { runAction } from '@/lib/action'
import { submitFeedback } from '@/lib/feedback'
import { feedbackRequestSchema, type FeedbackRequest } from '@/types/api/feedback'

export async function sendFeedback(input: FeedbackRequest) {
  return runAction(
    { role: 'user', schema: feedbackRequestSchema, limit: null },
    input,
    (actor, value) => submitFeedback(actor.id, value)
  )
}
