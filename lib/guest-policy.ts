import type { Redis } from '@upstash/redis'
import * as z from 'zod'

/**
 * Policy layer for guest (signed-out) chat quotas, refunds, IPv6 /64 bucketing,
 * bounded web search allowances, and server-authoritative response metadata.
 *
 * Deliberately depends only on the small `GuestPolicyStore` interface below so
 * the backing store can be swapped (e.g. Redis -> Cloudflare Durable Object)
 * without touching policy rules or route logic.
 */

export interface GuestCounterSnapshot {
  count: number
  /** Epoch milliseconds when this counter's window expires and resets. */
  resetAt: number
}

export interface GuestPolicyStore {
  /**
   * Atomically increments `key` by 1, setting `ttlSeconds` only when the key is
   * created, and returns the new count plus the window reset time (epoch ms).
   */
  increment(key: string, ttlSeconds: number): Promise<GuestCounterSnapshot>

  /**
   * Atomically decrements `key` by 1 (clamped at 0, preserving the existing
   * expiry) when a reserved slot is refunded.
   */
  decrement(key: string): Promise<GuestCounterSnapshot>

  /**
   * Reads the current count and reset time for `key` without mutating it.
   * Returns `null` when absent or expired.
   */
  get(key: string): Promise<GuestCounterSnapshot | null>
}

export const DEFAULT_GUEST_MESSAGE_LIMIT = 10
export const DEFAULT_GUEST_IP_DAILY_LIMIT = 300
export const DEFAULT_GUEST_GLOBAL_DAILY_LIMIT = 5000
export const DEFAULT_GUEST_WINDOW_SECONDS = 24 * 60 * 60
export const DEFAULT_GUEST_MAX_OUTPUT_TOKENS = 2500
export const DEFAULT_GUEST_WEB_SEARCH_DAILY_LIMIT = 3
export const DEFAULT_GUEST_GLOBAL_WEB_SEARCH_DAILY_LIMIT = 500

export interface GuestPolicyConfig {
  perGuestLimit: number
  perIpLimit: number
  globalDailyLimit: number
  windowSeconds: number
  maxOutputTokens: number
  perGuestWebSearchLimit: number
  globalWebSearchDailyLimit: number
}

export interface GuestQuotaStatus {
  limit: number
  used: number
  remaining: number
  /** Epoch milliseconds when the active window resets (0 when no messages used yet). */
  resetAt: number
}

export interface GuestQuotaReservation {
  guestKey: string
  ipKey: string
  globalKey: string
  refunded: boolean
}

export type GuestQuotaReason = 'guest' | 'ip' | 'global'

export type GuestQuotaReserveResult =
  | {
      allowed: true
      reservation: GuestQuotaReservation
      status: GuestQuotaStatus
    }
  | {
      allowed: false
      reason: GuestQuotaReason
      status: GuestQuotaStatus
    }

const positiveInt = (raw: string | undefined, fallback: number): number => {
  const value = Number.parseInt(raw ?? '', 10)
  return Number.isFinite(value) && value > 0 ? value : fallback
}

const clampedInt = (raw: string | undefined, fallback: number, min: number, max: number): number => {
  const parsed = positiveInt(raw, fallback)
  return Math.min(max, Math.max(min, parsed))
}

export function loadGuestPolicyConfig(
  env: Record<string, string | undefined> = process.env
): GuestPolicyConfig {
  return {
    perGuestLimit: positiveInt(env.GUEST_MESSAGE_LIMIT, DEFAULT_GUEST_MESSAGE_LIMIT),
    perIpLimit: positiveInt(env.GUEST_IP_DAILY_LIMIT, DEFAULT_GUEST_IP_DAILY_LIMIT),
    globalDailyLimit: positiveInt(env.GUEST_GLOBAL_DAILY_LIMIT, DEFAULT_GUEST_GLOBAL_DAILY_LIMIT),
    windowSeconds: positiveInt(env.GUEST_QUOTA_WINDOW_SECONDS, DEFAULT_GUEST_WINDOW_SECONDS),
    maxOutputTokens: clampedInt(
      env.GUEST_MAX_OUTPUT_TOKENS,
      DEFAULT_GUEST_MAX_OUTPUT_TOKENS,
      1000,
      4096
    ),
    perGuestWebSearchLimit: positiveInt(
      env.GUEST_WEB_SEARCH_DAILY_LIMIT,
      DEFAULT_GUEST_WEB_SEARCH_DAILY_LIMIT
    ),
    globalWebSearchDailyLimit: positiveInt(
      env.GUEST_GLOBAL_WEB_SEARCH_DAILY_LIMIT,
      DEFAULT_GUEST_GLOBAL_WEB_SEARCH_DAILY_LIMIT
    ),
  }
}

// ---------------------------------------------------------------------------
// IP normalization (IPv4 exact, IPv6 grouped by /64 prefix, IPv4-mapped -> IPv4)
// ---------------------------------------------------------------------------

const IPV4_PART = /^(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/

function parseIpv4(raw: string): string | null {
  const parts = raw.split('.')
  if (parts.length !== 4) return null
  const octets: number[] = []
  for (const part of parts) {
    if (!IPV4_PART.test(part)) return null
    octets.push(Number.parseInt(part, 10))
  }
  return octets.join('.')
}

const HEXTET_PATTERN = /^[0-9a-f]{1,4}$/

function parseIpv6Groups(raw: string): number[] | null {
  let input = raw.toLowerCase()
  const zoneIdx = input.indexOf('%')
  if (zoneIdx !== -1) input = input.slice(0, zoneIdx)
  if (input.startsWith('[') && input.endsWith(']')) {
    input = input.slice(1, -1)
  }

  // Handle embedded IPv4 tail (e.g. ::ffff:192.0.2.1 or 64:ff9b::192.0.2.1)
  const lastColon = input.lastIndexOf(':')
  if (lastColon === -1) return null
  const tail = input.slice(lastColon + 1)
  let embeddedV4Groups: number[] | null = null
  if (tail.includes('.')) {
    const v4 = parseIpv4(tail)
    if (!v4) return null
    const octets = v4.split('.').map(n => Number.parseInt(n, 10))
    const a = octets[0] ?? 0
    const b = octets[1] ?? 0
    const c = octets[2] ?? 0
    const d = octets[3] ?? 0
    embeddedV4Groups = [(a << 8) | b, (c << 8) | d]
    input = input.slice(0, lastColon)
    // Preserve trailing '::' when the embedded IPv4 immediately followed '::' (e.g. ::192.0.2.1)
    if (input.endsWith(':')) input = `${input}:`
  }

  const targetCount = embeddedV4Groups ? 6 : 8
  const doubleColonParts = input.split('::')
  if (doubleColonParts.length > 2) return null

  const parseSegment = (segment: string): number[] | null => {
    if (!segment) return []
    const items = segment.split(':')
    const result: number[] = []
    for (const item of items) {
      if (!HEXTET_PATTERN.test(item)) return null
      result.push(Number.parseInt(item, 16))
    }
    return result
  }

  let groups: number[]
  if (doubleColonParts.length === 2) {
    const left = parseSegment(doubleColonParts[0] ?? '')
    const right = parseSegment(doubleColonParts[1] ?? '')
    if (!left || !right) return null
    const missing = targetCount - (left.length + right.length)
    if (missing < 1) return null
    groups = [...left, ...new Array<number>(missing).fill(0), ...right]
  } else {
    const parsed = parseSegment(input)
    if (!parsed || parsed.length !== targetCount) return null
    groups = parsed
  }

  return embeddedV4Groups ? [...groups, ...embeddedV4Groups] : groups
}

/**
 * Normalizes a client IP for quota bucketing:
 * - IPv4 addresses are canonicalized (`203.0.113.5`)
 * - IPv4-mapped IPv6 addresses (`::ffff:203.0.113.5` or `::ffff:cb00:7105`) map to their IPv4
 * - All other IPv6 addresses are bucketed by their `/64` prefix (`2001:0db8:85a3:0000::/64`)
 * - Missing or unparseable values fail closed into the shared `'unknown'` bucket
 */
export function normalizeClientIpForQuota(ip: string | null | undefined): string {
  const trimmed = ip?.trim()
  if (!trimmed) return 'unknown'

  const v4 = parseIpv4(trimmed)
  if (v4) return v4

  const groups = parseIpv6Groups(trimmed)
  if (!groups || groups.length !== 8) return 'unknown'

  // IPv4-mapped IPv6 ::ffff:0:0/96 -> canonical IPv4 so v4 and v4-mapped share one bucket.
  const isIpv4Mapped =
    groups[0] === 0 &&
    groups[1] === 0 &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    groups[5] === 0xffff
  if (isIpv4Mapped) {
    const hi = groups[6] ?? 0
    const lo = groups[7] ?? 0
    return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`
  }

  const prefix = groups
    .slice(0, 4)
    .map(g => g.toString(16).padStart(4, '0'))
    .join(':')
  return `${prefix}::/64`
}

// ---------------------------------------------------------------------------
// Quota keys, reservation, refund, read, and web search budget
// ---------------------------------------------------------------------------

export const guestQuotaKey = (guestId: string) => `guest_quota:v2:id:${guestId}`
export const guestIpQuotaKey = (ip: string | null | undefined) =>
  `guest_quota:v2:ip:${normalizeClientIpForQuota(ip)}`
export const guestGlobalQuotaKey = () => `guest_quota:v2:global`
export const guestWebSearchKey = (guestId: string) => `guest_quota:v2:web:id:${guestId}`
export const guestGlobalWebSearchKey = () => `guest_quota:v2:web:global`

export async function readGuestQuotaStatus(
  store: GuestPolicyStore,
  guestId: string,
  config: GuestPolicyConfig
): Promise<GuestQuotaStatus> {
  const snap = await store.get(guestQuotaKey(guestId))
  const used = Math.max(0, snap?.count ?? 0)
  return {
    limit: config.perGuestLimit,
    used: Math.min(config.perGuestLimit, used),
    remaining: Math.max(0, config.perGuestLimit - used),
    resetAt: snap?.resetAt ?? 0,
  }
}

export async function reserveGuestQuota(
  store: GuestPolicyStore,
  identity: { guestId: string; ip: string | null },
  config: GuestPolicyConfig
): Promise<GuestQuotaReserveResult> {
  const gKey = guestQuotaKey(identity.guestId)
  const iKey = guestIpQuotaKey(identity.ip)
  const glKey = guestGlobalQuotaKey()

  const guestSnap = await store.increment(gKey, config.windowSeconds)
  if (guestSnap.count > config.perGuestLimit) {
    await store.decrement(gKey).catch(() => undefined)
    return {
      allowed: false,
      reason: 'guest',
      status: {
        limit: config.perGuestLimit,
        used: config.perGuestLimit,
        remaining: 0,
        resetAt: guestSnap.resetAt,
      },
    }
  }

  const ipSnap = await store.increment(iKey, config.windowSeconds)
  if (ipSnap.count > config.perIpLimit) {
    await Promise.allSettled([store.decrement(gKey), store.decrement(iKey)])
    const priorUsed = Math.max(0, guestSnap.count - 1)
    return {
      allowed: false,
      reason: 'ip',
      status: {
        limit: config.perGuestLimit,
        used: priorUsed,
        remaining: Math.max(0, config.perGuestLimit - priorUsed),
        resetAt: ipSnap.resetAt,
      },
    }
  }

  const globalSnap = await store.increment(glKey, config.windowSeconds)
  if (globalSnap.count > config.globalDailyLimit) {
    await Promise.allSettled([store.decrement(gKey), store.decrement(iKey), store.decrement(glKey)])
    const priorUsed = Math.max(0, guestSnap.count - 1)
    return {
      allowed: false,
      reason: 'global',
      status: {
        limit: config.perGuestLimit,
        used: priorUsed,
        remaining: Math.max(0, config.perGuestLimit - priorUsed),
        resetAt: globalSnap.resetAt,
      },
    }
  }

  return {
    allowed: true,
    reservation: {
      guestKey: gKey,
      ipKey: iKey,
      globalKey: glKey,
      refunded: false,
    },
    status: {
      limit: config.perGuestLimit,
      used: guestSnap.count,
      remaining: Math.max(0, config.perGuestLimit - guestSnap.count),
      resetAt: guestSnap.resetAt,
    },
  }
}

/**
 * Refunds a reserved quota slot when the request failed before the model
 * produced any answer. Idempotent on a given reservation object.
 */
export async function refundGuestQuota(
  store: GuestPolicyStore,
  reservation: GuestQuotaReservation
): Promise<boolean> {
  if (reservation.refunded) return false
  reservation.refunded = true
  await Promise.allSettled([
    store.decrement(reservation.guestKey),
    store.decrement(reservation.ipKey),
    store.decrement(reservation.globalKey),
  ])
  return true
}

export async function canGuestUseWebSearch(
  store: GuestPolicyStore,
  guestId: string,
  config: GuestPolicyConfig
): Promise<boolean> {
  const [guestSnap, globalSnap] = await Promise.all([
    store.get(guestWebSearchKey(guestId)),
    store.get(guestGlobalWebSearchKey()),
  ])
  const guestUsed = guestSnap?.count ?? 0
  const globalUsed = globalSnap?.count ?? 0
  return (
    guestUsed < config.perGuestWebSearchLimit &&
    globalUsed < config.globalWebSearchDailyLimit
  )
}

export async function recordGuestWebSearchUse(
  store: GuestPolicyStore,
  guestId: string,
  config: GuestPolicyConfig
): Promise<void> {
  await Promise.allSettled([
    store.increment(guestWebSearchKey(guestId), config.windowSeconds),
    store.increment(guestGlobalWebSearchKey(), config.windowSeconds),
  ])
}

// ---------------------------------------------------------------------------
// Response headers & JSON bodies
// ---------------------------------------------------------------------------

export function buildGuestQuotaHeaders(
  status: GuestQuotaStatus,
  extra: Record<string, string> = {}
): Record<string, string> {
  return {
    'X-Guest-Mode': 'true',
    'X-Guest-Message-Limit': String(status.limit),
    'X-Guest-Limit': String(status.limit),
    'X-Guest-Remaining': String(status.remaining),
    'X-Guest-Reset-At': String(status.resetAt),
    ...extra,
  }
}

export function buildGuestLimitBody(reason: GuestQuotaReason, status: GuestQuotaStatus) {
  const message =
    reason === 'ip'
      ? 'too many guest messages from this network today. sign in with Google to continue.'
      : reason === 'global'
        ? 'guest mode is at capacity for today. sign in with Google to continue right now.'
        : `you've used your ${status.limit} free messages for today. sign in with Google to keep chatting.`
  return {
    error: 'GUEST_LIMIT' as const,
    reason,
    message,
    limit: status.limit,
    remaining: status.remaining,
    resetAt: status.resetAt,
  }
}

// ---------------------------------------------------------------------------
// Store adapters (Memory for local dev/tests; Redis adapter over getRedis())
// ---------------------------------------------------------------------------

/** In-memory store for local development and tests. */
export function createMemoryGuestPolicyStore(now: () => number = Date.now): GuestPolicyStore {
  const entries = new Map<string, { count: number; expiresAt: number }>()

  const activeEntry = (key: string) => {
    const current = entries.get(key)
    if (!current) return null
    if (current.expiresAt <= now()) {
      entries.delete(key)
      return null
    }
    return current
  }

  return {
    async increment(key, ttlSeconds) {
      const current = activeEntry(key)
      const entry = current ?? { count: 0, expiresAt: now() + ttlSeconds * 1000 }
      entry.count += 1
      entries.set(key, entry)
      return { count: entry.count, resetAt: entry.expiresAt }
    },
    async decrement(key) {
      const current = activeEntry(key)
      if (!current) return { count: 0, resetAt: 0 }
      current.count = Math.max(0, current.count - 1)
      entries.set(key, current)
      return { count: current.count, resetAt: current.expiresAt }
    },
    async get(key) {
      const current = activeEntry(key)
      if (!current) return null
      return { count: current.count, resetAt: current.expiresAt }
    },
  }
}

const incrementTupleSchema = z.tuple([z.coerce.number(), z.unknown(), z.coerce.number()])
const getTupleSchema = z.tuple([z.union([z.coerce.number(), z.null()]), z.coerce.number()])

/**
 * Redis adapter implementing `GuestPolicyStore`. Kept here rather than inside
 * `lib/guest-quota.ts` so the Durable Object migration can swap the store in
 * `app/api/guest-chat/route.ts` without merge conflicts.
 */
export function createRedisGuestPolicyStore(
  redis: Redis,
  now: () => number = Date.now
): GuestPolicyStore {
  return {
    async increment(key, ttlSeconds) {
      const raw: unknown = await redis
        .multi()
        .incr(key)
        .expire(key, ttlSeconds, 'NX')
        .pttl(key)
        .exec()
      const [count, , pttlMs] = incrementTupleSchema.parse(raw)
      const remainingMs = pttlMs > 0 ? pttlMs : ttlSeconds * 1000
      return { count, resetAt: now() + remainingMs }
    },
    async decrement(key) {
      const raw: unknown = await redis.multi().decr(key).pttl(key).exec()
      const [rawCount, pttlMs] = getTupleSchema.parse(raw)
      const count = rawCount ?? 0
      if (count < 0) {
        // Clamp back to 0 without extending TTL.
        if (pttlMs > 0) {
          await redis.set(key, 0, { px: pttlMs }).catch(() => undefined)
        } else {
          await redis.del(key).catch(() => undefined)
        }
        return { count: 0, resetAt: pttlMs > 0 ? now() + pttlMs : 0 }
      }
      return { count, resetAt: pttlMs > 0 ? now() + pttlMs : 0 }
    },
    async get(key) {
      const raw: unknown = await redis.multi().get(key).pttl(key).exec()
      const [count, pttlMs] = getTupleSchema.parse(raw)
      if (count === null || pttlMs <= 0) return null
      return { count: Math.max(0, count), resetAt: now() + pttlMs }
    },
  }
}
