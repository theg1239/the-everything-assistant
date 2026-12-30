import { hexEquals } from './code-hash'
import type { SessionMfaVerification } from './mfa-state'

export type RateLimit = { max: number; windowSeconds: number }
export type UserRateLimitConfig = {
  requestsPerMinute: number
  requestsPerHour: number
  requestsPerDay: number
  enabled: boolean
}

export const EMAIL_CODE_TTL_SECONDS = 10 * 60
export const EMAIL_CODE_RESEND_COOLDOWN_MS = 60 * 1000
export const EMAIL_CODE_SEND_LIMIT = { max: 5, windowSeconds: 15 * 60 }
export const WEBAUTHN_CHALLENGE_TTL_SECONDS = 5 * 60
export type EmailCodeIssue = 'issued' | 'cooldown' | 'rate_limited'

type Counter = { count: number; expiresAt: number }
type Bucket = { tokens: number; lastRefill: number }
type Buckets = { minute: Bucket; hour: Bucket; day: Bucket }
type Challenge = { userId: string; challenge: string }

export type SubjectRow = { expiresAt: number } & (
  | { kind: 'chat'; buckets: Buckets }
  | { kind: 'window'; count: number }
  | { kind: 'step'; step: number }
  | {
      kind: 'email'
      sends: Counter
      pending?: { id: string; startedAt: number }
      code?: { hash: string; sentAt: number }
    }
  | { kind: 'session'; verification: SessionMfaVerification }
  | { kind: 'challenge'; value: Challenge }
)

type Storage = {
  read(): SubjectRow | undefined
  write(row: SubjectRow | undefined): Promise<void>
}

// Saturate at the cap. Rejections never extend a fixed window.
function consume(counter: Counter | undefined, limit: RateLimit, now: number, amount = 1) {
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > limit.max) return null
  if (counter && counter.expiresAt > now) {
    if (counter.count + amount > limit.max) return null
    return { count: counter.count + amount, expiresAt: counter.expiresAt }
  }
  return { count: amount, expiresAt: now + limit.windowSeconds * 1000 }
}

function chatBuckets(
  previous: Buckets | undefined,
  config: UserRateLimitConfig,
  now: number,
  spend: boolean
) {
  const refill = (bucket: Bucket | undefined, capacity: number, seconds: number) => {
    if (!Number.isSafeInteger(capacity) || capacity <= 0) {
      throw new Error('Invalid rate limit capacity')
    }
    const rate = capacity / seconds
    const last = bucket?.lastRefill ?? now
    const elapsed = Math.max(0, now - last) / 1000
    const balance = Math.min(capacity, (bucket?.tokens ?? capacity) + elapsed * rate)
    const allowed = balance >= 1
    const tokens = spend && allowed ? balance - 1 : balance
    return {
      state: { tokens, lastRefill: Math.max(now, last) },
      allowed,
      remaining: Math.floor(tokens),
      resetTime: Math.floor(now + ((capacity - tokens) / rate) * 1000),
    }
  }

  // Each window spends independently, even when another window denies the request.
  const minute = refill(previous?.minute, config.requestsPerMinute, 60)
  const hour = refill(previous?.hour, config.requestsPerHour, 3600)
  const day = refill(previous?.day, config.requestsPerDay, 86400)
  const denied = !minute.allowed ? 'minute' : !hour.allowed ? 'hour' : !day.allowed ? 'day' : null
  const summary = (window: typeof minute, name: string) => ({
    remaining: window.remaining,
    resetTime: !spend || (denied && denied !== name) ? 0 : window.resetTime,
  })
  const capacity = {
    minute: config.requestsPerMinute,
    hour: config.requestsPerHour,
    day: config.requestsPerDay,
  }
  return {
    spent: minute.allowed || hour.allowed || day.allowed,
    buckets: { minute: minute.state, hour: hour.state, day: day.state },
    result: {
      allowed: denied === null,
      error: denied ? `Rate limit exceeded: ${capacity[denied]} requests per ${denied}` : undefined,
      limits: {
        minute: summary(minute, 'minute'),
        hour: summary(hour, 'hour'),
        day: summary(day, 'day'),
      },
    },
  }
}

// No await between reading a subject and submitting its replacement to SQLite.
export class AccessSubject {
  constructor(
    private storage: Storage,
    private now: () => number = Date.now
  ) {}

  private live(now: number) {
    const row = this.storage.read()
    return row && row.expiresAt > now ? row : undefined
  }

  async consumeChat(config: UserRateLimitConfig) {
    const now = this.now()
    const row = this.live(now)
    const chat = chatBuckets(row?.kind === 'chat' ? row.buckets : undefined, config, now, true)
    if (chat.spent) {
      await this.storage.write({
        kind: 'chat',
        buckets: chat.buckets,
        expiresAt: chat.buckets.day.lastRefill + 2 * 86_400_000,
      })
    }
    return chat.result
  }

  async usage(config: UserRateLimitConfig) {
    const now = this.now()
    const row = this.live(now)
    const { limits } = chatBuckets(
      row?.kind === 'chat' ? row.buckets : undefined,
      config,
      now,
      false
    ).result
    return {
      minute: { remaining: limits.minute.remaining, limit: config.requestsPerMinute },
      hour: { remaining: limits.hour.remaining, limit: config.requestsPerHour },
      day: { remaining: limits.day.remaining, limit: config.requestsPerDay },
    }
  }

  async resetChat() {
    if (this.storage.read()?.kind === 'chat') await this.storage.write(undefined)
  }

  async increment(ttlSeconds: number, max: number) {
    const now = this.now()
    const row = this.live(now)
    const current = row?.kind === 'window' ? row : undefined
    const counter = consume(current, { max, windowSeconds: ttlSeconds }, now)
    if (!counter) return { allowed: false as const, resetAt: current!.expiresAt }
    await this.storage.write({ kind: 'window', ...counter })
    return { allowed: true as const, count: counter.count, resetAt: counter.expiresAt }
  }

  async decrement(resetAt: number) {
    const row = this.live(this.now())
    if (row?.kind === 'window' && row.expiresAt === resetAt && row.count > 0) {
      await this.storage.write({ ...row, count: row.count - 1 })
    }
  }

  async getCounter() {
    const row = this.live(this.now())
    return row?.kind === 'window' ? { count: row.count, resetAt: row.expiresAt } : null
  }

  async consumeWindow(limit: RateLimit, amount = 1) {
    const now = this.now()
    const row = this.live(now)
    const counter = consume(row?.kind === 'window' ? row : undefined, limit, now, amount)
    if (!counter) return null
    await this.storage.write({ kind: 'window', ...counter })
    return counter.count
  }

  async resetWindow() {
    if (this.storage.read()?.kind === 'window') await this.storage.write(undefined)
  }

  async claimStep(step: number) {
    const now = this.now()
    const row = this.live(now)
    if (row?.kind === 'step' && step <= row.step) return false
    await this.storage.write({ kind: 'step', step, expiresAt: now + 180_000 })
    return true
  }

  async reserveEmail(id: string) {
    const now = this.now()
    const row = this.live(now)
    const previous = row?.kind === 'email' ? row : undefined
    if (
      (previous?.pending && now - previous.pending.startedAt < EMAIL_CODE_RESEND_COOLDOWN_MS) ||
      (previous?.code && now - previous.code.sentAt < EMAIL_CODE_RESEND_COOLDOWN_MS)
    ) {
      return 'cooldown'
    }
    const sends = consume(previous?.sends, EMAIL_CODE_SEND_LIMIT, now)
    if (!sends) return 'rate_limited'
    await this.storage.write({
      kind: 'email',
      sends,
      pending: { id, startedAt: now },
      code: previous?.code,
      expiresAt: Math.max(
        sends.expiresAt,
        previous?.expiresAt ?? 0,
        now + EMAIL_CODE_RESEND_COOLDOWN_MS
      ),
    })
    return 'reserved'
  }

  async finishEmail(id: string, hash: string | null) {
    const now = this.now()
    const row = this.live(now)
    if (row?.kind !== 'email' || row.pending?.id !== id) return false
    const code = hash ? { hash, sentAt: now } : row.code
    await this.storage.write({
      kind: 'email',
      sends: row.sends,
      code,
      expiresAt: Math.max(
        row.sends.expiresAt,
        code ? code.sentAt + EMAIL_CODE_TTL_SECONDS * 1000 : 0
      ),
    })
    return true
  }

  async takeEmail(hash: string) {
    const now = this.now()
    const row = this.live(now)
    if (
      row?.kind !== 'email' ||
      !row.code ||
      now >= row.code.sentAt + EMAIL_CODE_TTL_SECONDS * 1000 ||
      !hexEquals(row.code.hash, hash)
    ) {
      return false
    }
    await this.storage.write({ ...row, code: undefined })
    return true
  }

  async readSession() {
    const row = this.live(this.now())
    return row?.kind === 'session' ? row.verification : null
  }

  async verifySession(verification: SessionMfaVerification, expiresAt: number) {
    await this.storage.write({ kind: 'session', verification, expiresAt })
  }

  async putChallenge(value: Challenge) {
    await this.storage.write({
      kind: 'challenge',
      value,
      expiresAt: this.now() + WEBAUTHN_CHALLENGE_TTL_SECONDS * 1000,
    })
  }

  async takeChallenge(userId: string) {
    const row = this.live(this.now())
    if (row?.kind !== 'challenge' || row.value.userId !== userId) return null
    await this.storage.write(undefined)
    return row.value.challenge
  }

  async clearSession() {
    const row = this.storage.read()
    if (row?.kind === 'session' || row?.kind === 'challenge') await this.storage.write(undefined)
  }
}

export type AccessClient = Pick<AccessSubject, keyof AccessSubject>
export type AccessStore = { getByName(name: string): AccessClient }

export function createMemoryAccessStore(now: () => number = Date.now): AccessStore {
  const rows = new Map<string, SubjectRow>()
  let sweepAt = 0
  return {
    getByName(name) {
      if (now() >= sweepAt) {
        for (const [key, row] of rows) if (row.expiresAt <= now()) rows.delete(key)
        sweepAt = now() + 60_000
      }
      return new AccessSubject(
        {
          read: () => rows.get(name),
          async write(row) {
            if (row) rows.set(name, row)
            else rows.delete(name)
          },
        },
        now
      )
    },
  }
}
