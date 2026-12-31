import assert from 'node:assert/strict'
import test from 'node:test'
import { classifyChatError } from '../lib/chat-errors'
import { noticeId } from '../lib/notice'
import { defaultSettings, flagsFor, mergeSettings } from '../lib/settings'
import { keepSeen, lastSeen } from '../lib/settings/last-seen'
import { modelChoice, noticeFor, plannerOpen, sections } from '../lib/settings/schema'

const usual = defaultSettings({})

test('the course planner shows from the first to the last day of a season', () => {
  const seasons = [{ name: 'winter', from: '2026-10-01', to: '2026-12-04' }]
  const on = (day: string) => plannerOpen({ show: 'season', seasons }, day)
  assert.deepEqual(['2026-09-30', '2026-10-01', '2026-12-04', '2026-12-05'].map(on), [
    false,
    true,
    true,
    false,
  ])
  assert.equal(plannerOpen({ show: 'always', seasons: [] }, '2026-01-01'), true)
  assert.equal(plannerOpen({ show: 'never', seasons }, '2026-10-02'), false)
})

test('a notice goes away after its last day, and a new text gets a new id', () => {
  const notice = { on: true, text: 'exams moved', until: '2026-12-30' }
  assert.equal(noticeFor(notice, '2026-12-30'), 'exams moved')
  assert.equal(noticeFor(notice, '2026-12-31'), null)
  assert.equal(noticeFor({ ...notice, on: false }, '2026-12-30'), null)
  assert.notEqual(noticeId('exams moved'), noticeId('exams moved again'))
})

test('saved settings win, and a broken one keeps the usual values', () => {
  const merged = mergeSettings(usual, [
    { key: 'features', value: { music: false } },
    { key: 'limits', value: { perDay: -4 } },
    { key: 'paused', value: ['someone'] },
    { key: 'unknown', value: true },
  ])
  assert.equal(merged.features.music, false)
  assert.equal(merged.features.rooms, true)
  assert.deepEqual(merged.limits, usual.limits)
  assert.deepEqual(merged.paused, ['someone'])
})

test('only the admin gets the control room', () => {
  const before = process.env.RATE_LIMIT_ADMIN_EMAIL
  process.env.RATE_LIMIT_ADMIN_EMAIL = 'a@example.invalid'
  try {
    assert.equal(flagsFor(usual, 'a@example.invalid').admin, true)
    assert.equal(flagsFor(usual, 'b@example.invalid').admin, false)
    assert.equal(flagsFor(usual, null).admin, false)
    process.env.RATE_LIMIT_ADMIN_EMAIL = ''
    assert.equal(flagsFor(usual, '').admin, false)
  } finally {
    if (before === undefined) delete process.env.RATE_LIMIT_ADMIN_EMAIL
    else process.env.RATE_LIMIT_ADMIN_EMAIL = before
  }
})

test('people without an account only ever get an OpenAI model', () => {
  const config = { provider: 'anthropic', modelId: 'claude-sonnet-5-6', effort: 'low' }
  assert.equal(modelChoice.safeParse({ role: 'guestChat', config }).success, false)
  assert.equal(modelChoice.safeParse({ role: 'chat', config }).success, true)
  assert.equal(sections.models.safeParse({ ...usual.models, guestChat: config }).success, false)
})

test('a paused account is told so', () => {
  assert.deepEqual(classifyChatError(new Error('{"error":"PAUSED"}')), { kind: 'paused' })
})

test('the copy kept for drawing pages has no limits and nobody’s id', async () => {
  const saved = new Map<string, Response>()
  const before = Object.getOwnPropertyDescriptor(globalThis, 'caches')
  Object.defineProperty(globalThis, 'caches', {
    configurable: true,
    value: {
      open: async () => ({
        match: async (key: string) => saved.get(key)?.clone(),
        put: async (key: string, answer: Response) => void saved.set(key, answer),
      }),
    },
  })
  try {
    assert.equal(await lastSeen(), null)
    await keepSeen([
      { key: 'features', value: { music: false } },
      { key: 'limits', value: { perDay: 5 } },
      { key: 'paused', value: ['someone'] },
    ])
    const rows = await lastSeen()
    assert.deepEqual(rows, [{ key: 'features', value: { music: false } }])
    assert.equal(mergeSettings(usual, rows!).features.music, false)
  } finally {
    if (before) Object.defineProperty(globalThis, 'caches', before)
    else Reflect.deleteProperty(globalThis, 'caches')
  }
})
