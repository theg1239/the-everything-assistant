'use server'

import { runAction } from '@/lib/action'
import { briefingRequest, deliverBriefing } from '@/lib/hub/briefing-email'

export async function sendBriefing(input: { scheduledAt?: string }) {
  return runAction({ role: 'user', schema: briefingRequest, limit: null }, input, deliverBriefing)
}
