import assert from 'node:assert/strict'
import test from 'node:test'
import { askWait, shouldRead } from '../lib/campus/pace'

const now = Date.parse('2026-12-30T12:00:00Z')
const ago = (minutes: number) => new Date(now - minutes * 60_000)

test('opening the app starts no second visit within hours, unless something was never read', () => {
  assert.equal(shouldRead('attendance', {}, now), true)
  assert.equal(shouldRead('attendance', { at: ago(60), visited: ago(60) }, now), false)
  assert.equal(shouldRead('attendance', { visited: ago(60), failed: true }, now), false)
  assert.equal(shouldRead('attendance', { visited: ago(181), failed: true }, now), true)
  assert.equal(shouldRead('attendance', { visited: ago(60) }, now), true)
  assert.equal(shouldRead('attendance', { at: ago(13 * 60), visited: ago(60) }, now), false)
  assert.equal(shouldRead('attendance', { at: ago(13 * 60), visited: ago(13 * 60) }, now), true)
  assert.equal(shouldRead('timetable', { at: ago(13 * 60), visited: ago(13 * 60) }, now), false)
})

test('refresh reads once however often it is pressed', () => {
  assert.equal(shouldRead('marks', { at: ago(11), visited: ago(11), asked: true }, now), true)
  assert.equal(shouldRead('marks', { at: ago(9), visited: ago(9), asked: true }, now), false)
  assert.equal(shouldRead('marks', { visited: ago(2), asked: true, failed: true }, now), false)
  assert.equal(shouldRead('marks', { visited: ago(4), asked: true, failed: true }, now), true)
  assert.equal(shouldRead('marks', { at: ago(900), visited: ago(1), asked: true }, now), false)
  assert.equal(shouldRead('marks', { visited: ago(11), asked: true }, now), true)
})

test('asking about a second thing right after the first still gets an answer', () => {
  assert.equal(shouldRead('marks', { visited: ago(1), asked: true }, now), true)
  assert.equal(shouldRead('marks', { at: ago(1500), visited: ago(1), asked: true }, now), true)
  assert.equal(
    shouldRead('marks', { at: ago(1500), visited: ago(1), asked: true, failed: true }, now),
    false
  )
})

test('refresh opens again sooner when a part failed', () => {
  assert.equal(askWait(ago(4).toISOString(), true, now), 0)
  assert.ok(askWait(ago(2).toISOString(), true, now) > 0)
  assert.ok(askWait(ago(4).toISOString(), false, now) > 0)
})
