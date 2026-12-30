import { getAccessStore } from '@/lib/access-store'
import { readSettings } from '@/lib/settings'
import type { UserRateLimitConfig } from './access-state'

export type { UserRateLimitConfig } from './access-state'

type RateDecision = {
  allowed: boolean
  error?: string
  limits: Record<'minute' | 'hour' | 'day', { remaining: number; resetTime: number }>
}

export class UserRateLimiter {
  constructor(
    private config: UserRateLimitConfig,
    private store = getAccessStore()
  ) {}

  private subject(userId: string) {
    if (!this.store) {
      throw new Error(
        'AccessState Durable Object required for rate limiting. Use pnpm preview or next dev.'
      )
    }
    return this.store.getByName(`user_rate_limit:${userId}`)
  }

  async checkRateLimit(userId: string): Promise<RateDecision> {
    if (!this.config.enabled) {
      return {
        allowed: true,
        limits: {
          minute: { remaining: this.config.requestsPerMinute, resetTime: 0 },
          hour: { remaining: this.config.requestsPerHour, resetTime: 0 },
          day: { remaining: this.config.requestsPerDay, resetTime: 0 },
        },
      }
    }
    return this.subject(userId).consumeChat(this.config)
  }

  async getUserUsageStats(userId: string) {
    return this.subject(userId).usage(this.config)
  }

  async resetUserLimits(userId: string) {
    await this.subject(userId).resetChat()
  }

  getConfig(): UserRateLimitConfig {
    return { ...this.config }
  }
}

async function rateLimitConfig(): Promise<UserRateLimitConfig> {
  const { perMinute, perHour, perDay } = (await readSettings()).limits
  return {
    requestsPerMinute: perMinute,
    requestsPerHour: perHour,
    requestsPerDay: perDay,
    enabled: process.env.USER_RATE_LIMITING_ENABLED !== 'false',
  }
}

export const userRateLimiter = async () => new UserRateLimiter(await rateLimitConfig())

export class UserRateLimitError extends Error {
  /**
   * @param resetTime Epoch ms when the exhausted window refills (sent to clients as `resetTime`).
   */
  constructor(
    reason: string | undefined,
    readonly resetTime?: number
  ) {
    super(`Rate limit: ${reason ?? 'too many requests'}`)
    this.name = 'UserRateLimitError'
  }
}

export class UserPausedError extends UserRateLimitError {
  constructor() {
    super('paused')
    this.name = 'UserPausedError'
  }
}

/** Throws `UserRateLimitError` when `userId` is over quota. No-op when disabled or anonymous. */
export async function enforceUserRateLimit(userId: string | null | undefined): Promise<void> {
  if (!userId) return
  if ((await readSettings()).paused.includes(userId)) throw new UserPausedError()
  const limiter = await userRateLimiter()
  if (limiter.getConfig().enabled) assertUserRateLimit(await limiter.checkRateLimit(userId))
}

export function assertUserRateLimit(result: RateDecision) {
  if (!result.allowed) {
    // Only the exhausted window reports a non-zero reset time.
    const resetTime = Math.max(
      result.limits.minute.resetTime,
      result.limits.hour.resetTime,
      result.limits.day.resetTime
    )
    throw new UserRateLimitError(result.error, resetTime > 0 ? resetTime : undefined)
  }
}
