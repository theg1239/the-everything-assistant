import { APICallError, TypeValidationError } from 'ai'
import * as z from 'zod'
import { isRecord } from '@/lib/json'
import type { GuestQuotaReason } from '@/lib/guest-policy'

/**
 * Structured classification of guest chat errors. Kept separate from
 * `lib/chat-errors.ts` so existing signed-in classifications and tests stay
 * untouched while guest chat gets distinct handling for offline, Turnstile,
 * quota limits, rate limits, unavailable (503), and server/stream failures.
 */

const guestErrorBodySchema = z
  .object({
    error: z.string().optional(),
    reason: z.enum(['guest', 'ip', 'global']).optional(),
    message: z.string().optional(),
    type: z.enum(['user_rate_limit', 'model_rate_limit']).optional(),
    limit: z.number().optional(),
    remaining: z.number().optional(),
    resetAt: z.number().optional(),
    resetTime: z.union([z.string(), z.number()]).optional(),
  })
  .loose()

export type GuestChatErrorKind =
  | 'offline'
  | 'guest_limit'
  | 'turnstile_required'
  | 'rate_limit'
  | 'unavailable'
  | 'server_error'
  | 'stream_abort'

export interface GuestChatError {
  kind: GuestChatErrorKind
  message: string
  reason?: GuestQuotaReason
  limit?: number
  remaining?: number
  resetAt?: number
  midStream?: boolean
}

function parseBody(raw: string | undefined) {
  if (!raw) return null
  try {
    const parsed = guestErrorBodySchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

function extractHttpFields(error: unknown): { status?: number; body?: string; message?: string } {
  if (APICallError.isInstance(error)) {
    return {
      status: error.statusCode,
      body: error.responseBody,
      message: error.message,
    }
  }
  if (error instanceof Error) {
    const rec = isRecord(error) ? error : null
    const status =
      typeof rec?.statusCode === 'number'
        ? rec.statusCode
        : typeof rec?.status === 'number'
          ? rec.status
          : undefined
    const body = typeof rec?.responseBody === 'string' ? rec.responseBody : undefined
    return { status, body, message: error.message }
  }
  if (isRecord(error)) {
    const status =
      typeof error.statusCode === 'number'
        ? error.statusCode
        : typeof error.status === 'number'
          ? error.status
          : undefined
    const body = typeof error.responseBody === 'string' ? error.responseBody : undefined
    const message = typeof error.message === 'string' ? error.message : undefined
    return { status, body, message }
  }
  return {}
}

function parseResetTimestamp(value: string | number | undefined): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Date.parse(value)
    if (!Number.isNaN(parsed)) return parsed
  }
  return undefined
}

export function isLikelyNetworkError(error: unknown): boolean {
  if (error instanceof TypeError) return true
  if (error instanceof Error) {
    const msg = error.message.toLowerCase()
    return (
      msg.includes('failed to fetch') ||
      msg.includes('networkerror') ||
      msg.includes('network request failed') ||
      msg.includes('load failed') ||
      msg.includes('internet disconnected')
    )
  }
  return false
}

export function classifyGuestChatError(
  error: unknown,
  options: { isOnline?: boolean; midStream?: boolean } = {}
): GuestChatError {
  const { isOnline = true, midStream = false } = options

  if (TypeValidationError.isInstance(error)) {
    if (isRecord(error.value) && error.value.type === 'abort') {
      return {
        kind: 'stream_abort',
        message: 'the connection dropped mid-reply.',
        midStream: true,
      }
    }
  }

  const { status, body: rawBody, message: rawMessage } = extractHttpFields(error)
  // AI SDK's DefaultChatTransport wraps non-2xx responses as `new Error(responseText)` when
  // throwing from fetch, so `rawMessage` itself may contain our JSON error payload.
  const body = parseBody(rawBody) ?? parseBody(rawMessage)

  if (body?.error === 'GUEST_LIMIT') {
    return {
      kind: 'guest_limit',
      reason: body.reason ?? 'guest',
      message:
        body.message ??
        "you've used your free messages for today. sign in with Google to keep chatting.",
      limit: body.limit,
      remaining: body.remaining ?? 0,
      resetAt: body.resetAt,
    }
  }

  if (body?.error === 'TURNSTILE_REQUIRED') {
    return {
      kind: 'turnstile_required',
      message:
        body.message ?? 'quick browser check did not complete — try again to send your message.',
    }
  }

  if (status === 503 || body?.error === 'UNAVAILABLE') {
    return {
      kind: 'unavailable',
      message:
        body?.message ??
        'guest mode is temporarily unavailable. try again in a bit, or sign in with Google.',
    }
  }

  if (status === 429 || body?.error === 'RATE_LIMIT_EXCEEDED' || body?.type !== undefined) {
    return {
      kind: 'rate_limit',
      message:
        body?.message ?? 'slow down a sec — too many requests right now. try again in a moment.',
      resetAt: body?.resetAt ?? parseResetTimestamp(body?.resetTime),
    }
  }

  if (!isOnline || (status === undefined && !body && isLikelyNetworkError(error))) {
    return {
      kind: 'offline',
      message: 'check your connection and try again — your message is still in the box.',
      midStream,
    }
  }

  return {
    kind: 'server_error',
    message: midStream
      ? 'the reply cut off before finishing — try again.'
      : 'something went wrong on our side — try again.',
    midStream,
  }
}

export function formatRelativeReset(resetAt: number, now: number = Date.now()): string {
  if (!resetAt || resetAt <= now) return 'shortly'
  const diffMs = resetAt - now
  const totalMinutes = Math.ceil(diffMs / 60_000)
  if (totalMinutes < 2) return 'in about a minute'
  if (totalMinutes < 60) return `in ${totalMinutes} minutes`
  const hours = Math.floor(totalMinutes / 60)
  const mins = totalMinutes % 60
  if (hours >= 24) return 'in 24 hours'
  if (hours >= 6 || mins < 10) return `in ${hours} hour${hours === 1 ? '' : 's'}`
  return `in ${hours}h ${mins}m`
}
