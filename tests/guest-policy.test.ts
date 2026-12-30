import assert from 'node:assert/strict'
import test from 'node:test'
import { APICallError } from 'ai'
import {
  DEFAULT_GUEST_GLOBAL_DAILY_LIMIT,
  DEFAULT_GUEST_IP_DAILY_LIMIT,
  DEFAULT_GUEST_MESSAGE_LIMIT,
  DEFAULT_GUEST_WINDOW_SECONDS,
  buildGuestLimitBody,
  buildGuestQuotaHeaders,
  canGuestUseWebSearch,
  createMemoryGuestPolicyStore,
  loadGuestPolicyConfig,
  normalizeClientIpForQuota,
  readGuestQuotaStatus,
  recordGuestWebSearchUse,
  refundGuestQuota,
  reserveGuestQuota,
  type GuestPolicyConfig,
} from '../lib/guest-policy'
import { detectPersonalVtopIntent, sanitizePendingGuestQuestion } from '../lib/guest-personal'
import { classifyGuestChatError, formatRelativeReset } from '../lib/guest-errors'

const smallConfig: GuestPolicyConfig = {
  perGuestLimit: 3,
  perIpLimit: 5,
  globalDailyLimit: 7,
  windowSeconds: 60,
  maxOutputTokens: 2500,
  perGuestWebSearchLimit: 2,
  globalWebSearchDailyLimit: 3,
}

test('loadGuestPolicyConfig uses 10/guest, 300/IP, 5000/global, 24h defaults and reads overrides', () => {
  const defaults = loadGuestPolicyConfig({})
  assert.equal(defaults.perGuestLimit, DEFAULT_GUEST_MESSAGE_LIMIT)
  assert.equal(defaults.perGuestLimit, 10)
  assert.equal(defaults.perIpLimit, DEFAULT_GUEST_IP_DAILY_LIMIT)
  assert.equal(defaults.perIpLimit, 300)
  assert.equal(defaults.globalDailyLimit, DEFAULT_GUEST_GLOBAL_DAILY_LIMIT)
  assert.equal(defaults.windowSeconds, DEFAULT_GUEST_WINDOW_SECONDS)
  assert.equal(defaults.windowSeconds, 86_400)

  const custom = loadGuestPolicyConfig({
    GUEST_MESSAGE_LIMIT: '15',
    GUEST_IP_DAILY_LIMIT: '450',
    GUEST_GLOBAL_DAILY_LIMIT: '9000',
    GUEST_QUOTA_WINDOW_SECONDS: '3600',
    GUEST_MAX_OUTPUT_TOKENS: '3000',
    GUEST_WEB_SEARCH_DAILY_LIMIT: '4',
  })
  assert.equal(custom.perGuestLimit, 15)
  assert.equal(custom.perIpLimit, 450)
  assert.equal(custom.globalDailyLimit, 9000)
  assert.equal(custom.windowSeconds, 3600)
  assert.equal(custom.maxOutputTokens, 3000)
  assert.equal(custom.perGuestWebSearchLimit, 4)

  // Invalid / non-positive values fall back safely.
  const invalid = loadGuestPolicyConfig({
    GUEST_MESSAGE_LIMIT: '0',
    GUEST_IP_DAILY_LIMIT: '-5',
    GUEST_GLOBAL_DAILY_LIMIT: 'abc',
  })
  assert.equal(invalid.perGuestLimit, 10)
  assert.equal(invalid.perIpLimit, 300)
  assert.equal(invalid.globalDailyLimit, 5000)
})

test('normalizeClientIpForQuota canonicalizes IPv4, buckets IPv6 by /64, and maps IPv4-mapped IPv6', () => {
  assert.equal(normalizeClientIpForQuota('203.0.113.5'), '203.0.113.5')
  assert.equal(normalizeClientIpForQuota('  203.0.113.5  '), '203.0.113.5')

  // Same /64 with different interface IDs & formatting share one bucket.
  const a = normalizeClientIpForQuota('2001:db8:85a3:0:0:8a2e:370:7334')
  const b = normalizeClientIpForQuota('2001:0DB8:85A3:0000:ffff:1234::1')
  const c = normalizeClientIpForQuota('2001:db8:85a3::1')
  assert.equal(a, '2001:0db8:85a3:0000::/64')
  assert.equal(b, a)
  assert.equal(c, a)

  // Different /64 prefix gets its own bucket.
  const otherPrefix = normalizeClientIpForQuota('2001:db8:85a3:1::1')
  assert.equal(otherPrefix, '2001:0db8:85a3:0001::/64')
  assert.notEqual(otherPrefix, a)

  // Loopback & zone IDs & brackets.
  assert.equal(normalizeClientIpForQuota('::1'), '0000:0000:0000:0000::/64')
  assert.equal(normalizeClientIpForQuota('[2001:db8::42]'), '2001:0db8:0000:0000::/64')
  assert.equal(normalizeClientIpForQuota('fe80::1%en0'), 'fe80:0000:0000:0000::/64')

  // IPv4-mapped IPv6 shares the IPv4 bucket.
  assert.equal(normalizeClientIpForQuota('::ffff:203.0.113.5'), '203.0.113.5')
  assert.equal(normalizeClientIpForQuota('::ffff:cb00:7105'), '203.0.113.5')

  // Missing or malformed inputs fail closed into shared unknown bucket.
  assert.equal(normalizeClientIpForQuota(null), 'unknown')
  assert.equal(normalizeClientIpForQuota(''), 'unknown')
  assert.equal(normalizeClientIpForQuota('not-an-ip'), 'unknown')
  assert.equal(normalizeClientIpForQuota('999.0.0.1'), 'unknown')
})

test('IPv6 hosts in the same /64 share the IP quota bucket', async () => {
  let now = 1_000_000
  const store = createMemoryGuestPolicyStore(() => now)
  const cfg: GuestPolicyConfig = { ...smallConfig, perGuestLimit: 10, perIpLimit: 2, globalDailyLimit: 50 }

  const r1 = await reserveGuestQuota(store, { guestId: 'g1', ip: '2001:db8:abcd:1::1111' }, cfg)
  const r2 = await reserveGuestQuota(store, { guestId: 'g2', ip: '2001:db8:abcd:1::2222' }, cfg)
  const r3 = await reserveGuestQuota(store, { guestId: 'g3', ip: '2001:db8:abcd:1::3333' }, cfg)
  assert.equal(r1.allowed, true)
  assert.equal(r2.allowed, true)
  assert.equal(r3.allowed, false)
  if (!r3.allowed) assert.equal(r3.reason, 'ip')

  // A different /64 is unaffected.
  const r4 = await reserveGuestQuota(store, { guestId: 'g4', ip: '2001:db8:abcd:2::1111' }, cfg)
  assert.equal(r4.allowed, true)
})

test('reserveGuestQuota enforces per-guest, per-IP, and global limits and tracks remaining + resetAt', async () => {
  let now = 5_000_000
  const store = createMemoryGuestPolicyStore(() => now)

  // Per-guest limit (3)
  const r1 = await reserveGuestQuota(store, { guestId: 'alice', ip: '198.51.100.1' }, smallConfig)
  assert.equal(r1.allowed, true)
  if (r1.allowed) {
    assert.equal(r1.status.remaining, 2)
    assert.equal(r1.status.used, 1)
    assert.equal(r1.status.resetAt, now + 60_000)
  }

  await reserveGuestQuota(store, { guestId: 'alice', ip: '198.51.100.1' }, smallConfig)
  const r3 = await reserveGuestQuota(store, { guestId: 'alice', ip: '198.51.100.1' }, smallConfig)
  assert.equal(r3.allowed, true)
  if (r3.allowed) assert.equal(r3.status.remaining, 0)

  const deniedGuest = await reserveGuestQuota(store, { guestId: 'alice', ip: '198.51.100.1' }, smallConfig)
  assert.equal(deniedGuest.allowed, false)
  if (!deniedGuest.allowed) {
    assert.equal(deniedGuest.reason, 'guest')
    assert.equal(deniedGuest.status.remaining, 0)
    assert.equal(deniedGuest.status.resetAt, now + 60_000)
  }

  // Alice's rejected request did not consume IP or global slots: Bob on same IP gets 2 more (total 5 on IP).
  assert.equal((await reserveGuestQuota(store, { guestId: 'bob', ip: '198.51.100.1' }, smallConfig)).allowed, true)
  assert.equal((await reserveGuestQuota(store, { guestId: 'bob', ip: '198.51.100.1' }, smallConfig)).allowed, true)
  const deniedIp = await reserveGuestQuota(store, { guestId: 'bob', ip: '198.51.100.1' }, smallConfig)
  assert.equal(deniedIp.allowed, false)
  if (!deniedIp.allowed) {
    assert.equal(deniedIp.reason, 'ip')
    // Bob's personal counter was rolled back when IP denied him.
    assert.equal(deniedIp.status.used, 2)
    assert.equal(deniedIp.status.remaining, 1)
  }

  // Global daily ceiling (7): 5 used so far, so 2 more from another IP succeed, 3rd hits global cap.
  assert.equal((await reserveGuestQuota(store, { guestId: 'carol', ip: '203.0.113.9' }, smallConfig)).allowed, true)
  assert.equal((await reserveGuestQuota(store, { guestId: 'carol', ip: '203.0.113.9' }, smallConfig)).allowed, true)
  const deniedGlobal = await reserveGuestQuota(store, { guestId: 'carol', ip: '203.0.113.9' }, smallConfig)
  assert.equal(deniedGlobal.allowed, false)
  if (!deniedGlobal.allowed) {
    assert.equal(deniedGlobal.reason, 'global')
    assert.equal(deniedGlobal.status.used, 2)
  }
})

test('refundGuestQuota restores guest, IP, and global slots once and is idempotent', async () => {
  const now = 2_000_000
  const store = createMemoryGuestPolicyStore(() => now)
  const cfg: GuestPolicyConfig = { ...smallConfig, perGuestLimit: 1, perIpLimit: 1, globalDailyLimit: 1 }

  const res = await reserveGuestQuota(store, { guestId: 'dan', ip: '203.0.113.4' }, cfg)
  assert.equal(res.allowed, true)
  if (!res.allowed) return

  // While reserved, all 3 buckets are full.
  assert.equal((await reserveGuestQuota(store, { guestId: 'dan', ip: '203.0.113.4' }, cfg)).allowed, false)

  // Refund restores all 3 buckets; calling twice is a no-op.
  assert.equal(await refundGuestQuota(store, res.reservation), true)
  assert.equal(await refundGuestQuota(store, res.reservation), false)

  const status = await readGuestQuotaStatus(store, 'dan', cfg)
  assert.equal(status.used, 0)
  assert.equal(status.remaining, 1)

  // Dan can now succeed on retry.
  const retry = await reserveGuestQuota(store, { guestId: 'dan', ip: '203.0.113.4' }, cfg)
  assert.equal(retry.allowed, true)
})

test('quota resets automatically after window expiry', async () => {
  let now = 10_000_000
  const store = createMemoryGuestPolicyStore(() => now)
  const cfg: GuestPolicyConfig = { ...smallConfig, perGuestLimit: 1, windowSeconds: 60 }

  assert.equal((await reserveGuestQuota(store, { guestId: 'erin', ip: '203.0.113.8' }, cfg)).allowed, true)
  assert.equal((await reserveGuestQuota(store, { guestId: 'erin', ip: '203.0.113.8' }, cfg)).allowed, false)

  now += 60_001
  const freshStatus = await readGuestQuotaStatus(store, 'erin', cfg)
  assert.equal(freshStatus.used, 0)
  assert.equal(freshStatus.remaining, 1)
  assert.equal(freshStatus.resetAt, 0)

  const afterReset = await reserveGuestQuota(store, { guestId: 'erin', ip: '203.0.113.8' }, cfg)
  assert.equal(afterReset.allowed, true)
})

test('bounded guest web search enforces per-guest and global daily ceilings', async () => {
  const store = createMemoryGuestPolicyStore()
  assert.equal(await canGuestUseWebSearch(store, 'g1', smallConfig), true)
  await recordGuestWebSearchUse(store, 'g1', smallConfig)
  await recordGuestWebSearchUse(store, 'g1', smallConfig)
  // g1 hit perGuestWebSearchLimit (2)
  assert.equal(await canGuestUseWebSearch(store, 'g1', smallConfig), false)
  // g2 still allowed (global is 2 < 3)
  assert.equal(await canGuestUseWebSearch(store, 'g2', smallConfig), true)
  await recordGuestWebSearchUse(store, 'g2', smallConfig)
  // global ceiling (3) reached -> g3 blocked too
  assert.equal(await canGuestUseWebSearch(store, 'g3', smallConfig), false)
})

test('buildGuestQuotaHeaders and buildGuestLimitBody include authoritative counts and resetAt', () => {
  const status = { limit: 10, used: 10, remaining: 0, resetAt: 1_900_000_000_000 }
  const headers = buildGuestQuotaHeaders(status, { 'X-Guest-Verified': '1' })
  assert.equal(headers['X-Guest-Limit'], '10')
  assert.equal(headers['X-Guest-Remaining'], '0')
  assert.equal(headers['X-Guest-Reset-At'], '1900000000000')
  assert.equal(headers['X-Guest-Verified'], '1')

  const body = buildGuestLimitBody('guest', status)
  assert.equal(body.error, 'GUEST_LIMIT')
  assert.equal(body.reason, 'guest')
  assert.equal(body.remaining, 0)
  assert.equal(body.resetAt, 1_900_000_000_000)
})

test('detectPersonalVtopIntent catches personal asks without false-positiving on public VIT questions', () => {
  assert.equal(detectPersonalVtopIntent('check my attendance percentage')?.topic, 'attendance')
  assert.equal(detectPersonalVtopIntent('show me my grades for this semester')?.topic, 'grades')
  assert.equal(detectPersonalVtopIntent('what is my cgpa?')?.topic, 'grades')
  assert.equal(detectPersonalVtopIntent("what's my last class tomorrow")?.topic, 'timetable')
  assert.equal(detectPersonalVtopIntent('what is my nightslip status?')?.topic, 'hostel')
  assert.equal(detectPersonalVtopIntent('show grades')?.topic, 'grades')

  // Public VIT questions MUST NOT match as personal.
  assert.equal(detectPersonalVtopIntent('explain the CAT and FAT exam pattern'), null)
  assert.equal(detectPersonalVtopIntent('how does the grading system work at VIT?'), null)
  assert.equal(detectPersonalVtopIntent('what is the minimum attendance rule at VIT?'), null)
  assert.equal(detectPersonalVtopIntent('find past papers for BCSE302L'), null)
  assert.equal(detectPersonalVtopIntent("what's today's mess menu?"), null)
  assert.equal(detectPersonalVtopIntent('what are the hostel facilities like?'), null)

  assert.equal(sanitizePendingGuestQuestion('  check my attendance  '), 'check my attendance')
  assert.equal(sanitizePendingGuestQuestion(''), null)
  assert.equal(sanitizePendingGuestQuestion('x'.repeat(501)), null)
})

test('classifyGuestChatError distinguishes offline, limit, turnstile, rate limit, unavailable, and server errors', () => {
  const apiErr = (statusCode: number, body: unknown) =>
    new APICallError({
      message: JSON.stringify(body),
      url: '/api/guest-chat',
      requestBodyValues: undefined,
      statusCode,
      responseBody: JSON.stringify(body),
    })

  const limit = classifyGuestChatError(
    apiErr(403, { error: 'GUEST_LIMIT', reason: 'guest', limit: 10, remaining: 0, resetAt: 12345 })
  )
  assert.equal(limit.kind, 'guest_limit')
  assert.equal(limit.remaining, 0)
  assert.equal(limit.resetAt, 12345)

  assert.equal(
    classifyGuestChatError(apiErr(403, { error: 'TURNSTILE_REQUIRED' })).kind,
    'turnstile_required'
  )
  assert.equal(
    classifyGuestChatError(apiErr(503, { error: 'UNAVAILABLE' })).kind,
    'unavailable'
  )
  assert.equal(
    classifyGuestChatError(apiErr(429, { error: 'RATE_LIMIT_EXCEEDED', type: 'user_rate_limit' })).kind,
    'rate_limit'
  )
  assert.equal(
    classifyGuestChatError(new TypeError('Failed to fetch'), { isOnline: false }).kind,
    'offline'
  )
  assert.equal(
    classifyGuestChatError(new TypeError('Failed to fetch'), { isOnline: true }).kind,
    'offline'
  )
  const mid = classifyGuestChatError(apiErr(500, { error: 'SERVER_ERROR' }), { midStream: true })
  assert.equal(mid.kind, 'server_error')
  assert.equal(mid.midStream, true)

  // Transport-wrapped raw JSON error string also classifies cleanly.
  assert.equal(
    classifyGuestChatError(new Error(JSON.stringify({ error: 'UNAVAILABLE' }))).kind,
    'unavailable'
  )

  const now = 1_000_000
  assert.equal(formatRelativeReset(now + 45 * 60_000, now), 'in 45 minutes')
  assert.equal(formatRelativeReset(now + 12 * 3_600_000, now), 'in 12 hours')
})
