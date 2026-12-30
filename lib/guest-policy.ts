import { createHash } from 'node:crypto'
import { isIP } from 'node:net'
import type { AccessStore } from './access-state'

export function guestPolicyStore(store: AccessStore | null) {
  if (!store) return null
  return {
    increment: (key: string, ttlSeconds: number, max: number) =>
      store.getByName(key).increment(ttlSeconds, max),
    decrement: (key: string, resetAt: number) => store.getByName(key).decrement(resetAt),
    get: (key: string) => store.getByName(key).getCounter(),
  }
}

export type GuestPolicyStore = NonNullable<ReturnType<typeof guestPolicyStore>>

export function loadGuestPolicyConfig(env: Record<string, string | undefined> = process.env) {
  function setting(key: string, fallback: number) {
    const value = Number(env[key])
    return Number.isSafeInteger(value) && value > 0 ? value : fallback
  }
  return {
    perGuestLimit: setting('GUEST_MESSAGE_LIMIT', 10),
    perIpLimit: setting('GUEST_IP_DAILY_LIMIT', 300),
    globalDailyLimit: setting('GUEST_GLOBAL_DAILY_LIMIT', 5000),
    windowSeconds: setting('GUEST_QUOTA_WINDOW_SECONDS', 86400),
    maxOutputTokens: Math.min(4096, Math.max(1000, setting('GUEST_MAX_OUTPUT_TOKENS', 2500))),
    perGuestWebSearchLimit: setting('GUEST_WEB_SEARCH_DAILY_LIMIT', 3),
    globalWebSearchDailyLimit: setting('GUEST_GLOBAL_WEB_SEARCH_DAILY_LIMIT', 500),
  }
}

export type GuestPolicyConfig = ReturnType<typeof loadGuestPolicyConfig>

export function normalizeClientIpForQuota(ip: string | null) {
  const value =
    ip
      ?.trim()
      .replace(/^\[|\]$/g, '')
      .split('%')[0] ?? ''
  if (isIP(value) === 4) return value
  if (isIP(value) !== 6) return 'unknown'

  // URL canonicalizes embedded IPv4 tails and compresses the longest zero run.
  const address = new URL(`http://[${value}]`).hostname.slice(1, -1)
  const [left, right] = address.split('::')
  const head = left ? left.split(':') : []
  const tail = right ? right.split(':') : []
  const groups = [...head, ...Array<string>(8 - head.length - tail.length).fill('0'), ...tail]
  if (groups.slice(0, 6).join(':') === '0:0:0:0:0:ffff') {
    return groups
      .slice(6)
      .flatMap(group => {
        const n = parseInt(group, 16)
        return [n >> 8, n & 255]
      })
      .join('.')
  }
  return (
    groups
      .slice(0, 4)
      .map(group => group.padStart(4, '0'))
      .join(':') + '::/64'
  )
}

const guestKey = (id: string) => `guest_quota:v2:id:${id}`

export async function readGuestQuotaStatus(
  store: GuestPolicyStore,
  id: string | null,
  config: GuestPolicyConfig
) {
  const snapshot = id ? await store.get(guestKey(id)) : null
  return {
    limit: config.perGuestLimit,
    remaining: Math.max(0, config.perGuestLimit - (snapshot?.count ?? 0)),
    resetAt: snapshot?.resetAt ?? 0,
  }
}

type Budget = [reason: 'guest' | 'ip' | 'global', key: string, max: number]

async function reserve(store: GuestPolicyStore, ttl: number, budgets: [Budget, ...Budget[]]) {
  const held: { key: string; resetAt: number; count: number }[] = []
  // Stream errors and completion can both report the same failed turn.
  async function refund() {
    await Promise.all(held.splice(0).map(({ key, resetAt }) => store.decrement(key, resetAt)))
  }
  try {
    for (const [reason, key, max] of budgets) {
      const slot = await store.increment(key, ttl, max)
      if (!slot.allowed) {
        await refund()
        return { allowed: false as const, reason, resetAt: slot.resetAt }
      }
      held.push({ key, ...slot })
    }
    return { allowed: true as const, first: held[0]!, refund }
  } catch (error) {
    await refund()
    throw error
  }
}

export async function reserveGuestQuota(
  store: GuestPolicyStore,
  id: string,
  ip: string | null,
  config: GuestPolicyConfig
) {
  const ipHash = createHash('sha256').update(normalizeClientIpForQuota(ip)).digest('hex')
  const limit = config.perGuestLimit
  const result = await reserve(store, config.windowSeconds, [
    ['guest', guestKey(id), limit],
    ['ip', `guest_quota:v2:ip:${ipHash}`, config.perIpLimit],
    ['global', 'guest_quota:v2:global', config.globalDailyLimit],
  ])
  if (!result.allowed) {
    return { ...result, status: { limit, remaining: 0, resetAt: result.resetAt } }
  }
  const { count, resetAt } = result.first
  return {
    allowed: true as const,
    refund: result.refund,
    status: { limit, remaining: limit - count, resetAt },
  }
}

export function reserveGuestSearch(store: GuestPolicyStore, id: string, config: GuestPolicyConfig) {
  return reserve(store, config.windowSeconds, [
    ['guest', `guest_quota:v2:web:id:${id}`, config.perGuestWebSearchLimit],
    ['global', 'guest_quota:v2:web:global', config.globalWebSearchDailyLimit],
  ])
}
