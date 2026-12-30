import { APICallError, RetryError } from 'ai'
import * as z from 'zod'
import { isRecord } from '@/lib/json'

export const TURN_TIMEOUT_MS = 300_000

export const chatErrorBodySchema = z
  .object({
    error: z.string().optional(),
    message: z.string().optional(),
    type: z.enum(['user_rate_limit', 'model_rate_limit']).optional(),
    resetTime: z.union([z.string(), z.number()]).optional(),
  })
  .loose()
export type ChatErrorBody = z.infer<typeof chatErrorBodySchema>

export type ChatErrorInfo =
  | { kind: 'guest_limit'; message?: string }
  | {
      kind: 'rate_limit'
      scope: 'user' | 'model'
      message?: string
      resetTime?: string | number
    }
  | { kind: 'session_expired' }
  | { kind: 'paused' }
  | { kind: 'other' }

export function parseChatErrorBody(text: string | undefined): ChatErrorBody | null {
  if (!text) return null
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return null
  }
  const parsed = chatErrorBodySchema.safeParse(json)
  return parsed.success ? parsed.data : null
}

function httpFieldsOf(error: unknown): { status?: number; body?: string } {
  if (APICallError.isInstance(error)) {
    return { status: error.statusCode, body: error.responseBody }
  }
  if (!isRecord(error)) return {}
  const status = [error.statusCode, error.status].find(value => typeof value === 'number')
  const body = typeof error.responseBody === 'string' ? error.responseBody : undefined
  return { status: typeof status === 'number' ? status : undefined, body }
}

export function classifyChatError(error: unknown): ChatErrorInfo {
  const { status, body: rawBody } = httpFieldsOf(error)
  const body = parseChatErrorBody(rawBody ?? (error instanceof Error ? error.message : undefined))
  if (status === 401 || body?.error === 'SESSION_EXPIRED') return { kind: 'session_expired' }

  if (body?.error === 'PAUSED') return { kind: 'paused' }

  if (body?.error === 'GUEST_LIMIT') return { kind: 'guest_limit', message: body.message }

  if (status === 429 || body?.error === 'RATE_LIMIT_EXCEEDED' || body?.type !== undefined) {
    return {
      kind: 'rate_limit',
      scope: body?.type === 'user_rate_limit' ? 'user' : 'model',
      message: body?.message,
      resetTime: body?.resetTime,
    }
  }

  return { kind: 'other' }
}

export function providerRateLimitOf(error: unknown): APICallError | null {
  const candidate = RetryError.isInstance(error) ? error.lastError : error
  return APICallError.isInstance(candidate) && candidate.statusCode === 429 ? candidate : null
}

export function retryAfterResetTime(
  error: APICallError,
  now: number = Date.now()
): number | undefined {
  const headers = error.responseHeaders ?? {}
  const value = Object.entries(headers).find(([name]) => name.toLowerCase() === 'retry-after')?.[1]
  if (!value) return undefined
  const seconds = Number(value)
  if (Number.isFinite(seconds)) return now + seconds * 1000
  const date = Date.parse(value)
  return Number.isNaN(date) ? undefined : date
}
