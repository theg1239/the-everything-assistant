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
    return this.store.getByName(`chat_limit:${userId}`)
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

const HINTS_PER_MESSAGE = 6

export async function enforceHintLimit(userId: string): Promise<void> {
  const { requestsPerMinute, requestsPerHour, requestsPerDay, enabled } = await rateLimitConfig()
  const limiter = new UserRateLimiter({
    requestsPerMinute: requestsPerMinute * HINTS_PER_MESSAGE,
    requestsPerHour: requestsPerHour * HINTS_PER_MESSAGE,
    requestsPerDay: requestsPerDay * HINTS_PER_MESSAGE,
    enabled,
  })
  await enforce(limiter, userId, `hints:${userId}`)
}

export async function enforceUserRateLimit(userId: string | null | undefined): Promise<void> {
  if (userId) await enforce(await userRateLimiter(), userId, userId)
}

export async function enforceAgentLimit(userId: string): Promise<void> {
  await enforce(await userRateLimiter(), userId, `agent:${userId}`)
}

async function enforce(limiter: UserRateLimiter, userId: string, counter: string) {
  if ((await readSettings()).paused.includes(userId)) throw new UserPausedError()
  if (limiter.getConfig().enabled) assertUserRateLimit(await limiter.checkRateLimit(counter))
}

export function assertUserRateLimit(result: RateDecision) {
  if (!result.allowed) {
    const resetTime = Math.max(
      result.limits.minute.resetTime,
      result.limits.hour.resetTime,
      result.limits.day.resetTime
    )
    throw new UserRateLimitError(result.error, resetTime > 0 ? resetTime : undefined)
  }
}
