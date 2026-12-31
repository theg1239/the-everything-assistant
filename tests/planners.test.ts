import assert from 'node:assert/strict'
import test from 'node:test'
import { plan } from '../components/public/attendance-planner'
import { semesterGpa as gpa } from '../lib/campus/grades'

test('missing the spare classes stays above 74%, which VTOP shows as 75%, and one more does not', () => {
  for (const [attended, missed] of [
    [27, 5],
    [30, 10],
    [3, 0],
    [75, 24],
    [20, 7],
    [37, 12],
  ] as const) {
    const { spare } = plan(attended, missed)
    assert.ok(100 * attended > 74 * (attended + missed + spare))
    assert.ok(100 * attended <= 74 * (attended + missed + spare + 1))
  }
})

test('attending the owed classes goes above 74% and one fewer does not', () => {
  for (const [attended, missed] of [
    [20, 10],
    [0, 4],
    [10, 40],
    [37, 13],
  ] as const) {
    const { owed } = plan(attended, missed)
    assert.ok(100 * (attended + owed) > 74 * (attended + owed + missed))
    assert.ok(100 * (attended + owed - 1) <= 74 * (attended + owed - 1 + missed))
  }
})

test('grades weigh by credits', () => {
  const { value, credits } = gpa([
    { credits: 4, grade: 'A' },
    { credits: 1, grade: 'S' },
    { credits: 3, grade: 'F' },
  ])
  assert.equal(credits, 8)
  assert.equal(value, 46 / 8)
})
