import { NextResponse } from 'next/server'
import { createFeedbackIssue } from '@/lib/feedback'
import { auth } from '@/lib/auth'
import { getAccessStore } from '@/lib/access-store'

/** Each submission opens a GitHub issue; cap per user per hour. */
const FEEDBACK_LIMIT_PER_HOUR = 5
const WINDOW_SECONDS = 60 * 60

export async function POST(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Sign in to send feedback.' }, { status: 401 })
  }

  const rawBody = await req.json().catch(() => null)
  if (!rawBody) {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const store = getAccessStore()
  if (!store) {
    console.error('[feedback] AccessState is not configured')
    return NextResponse.json({ error: 'Feedback is temporarily unavailable.' }, { status: 503 })
  }
  const count = await store
    .getByName(`feedback_rate:${session.user.id}`)
    .consumeWindow({ max: FEEDBACK_LIMIT_PER_HOUR, windowSeconds: WINDOW_SECONDS })
  if (count === null) {
    return NextResponse.json(
      { error: 'Too many submissions. Please try again later.' },
      { status: 429 }
    )
  }

  const result = await createFeedbackIssue(rawBody, { id: session.user.id })

  if (result.success) {
    return NextResponse.json({ success: true, issueUrl: result.issueUrl })
  }

  return NextResponse.json(
    { error: result.error, details: result.details },
    { status: result.status || 500 }
  )
}
