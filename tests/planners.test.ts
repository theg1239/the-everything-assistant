import assert from 'node:assert/strict'
import test from 'node:test'
import { plan } from '../components/public/attendance-planner'
import { semesterGpa as gpa } from '../lib/campus/grades'

test('missing the spare classes keeps 75% and one more loses it', () => {
  for (const [attended, missed] of [
    [27, 5],
    [30, 10],
    [3, 0],
    [75, 24],
  ] as const) {
    const { spare } = plan(attended, missed)
    assert.ok(attended / (attended + missed + spare) >= 0.75)
    assert.ok(attended / (attended + missed + spare + 1) < 0.75)
  }
})

test('attending the owed classes reaches 75% and one fewer does not', () => {
  for (const [attended, missed] of [
    [20, 10],
    [0, 4],
    [10, 40],
  ] as const) {
    const { owed } = plan(attended, missed)
    assert.ok((attended + owed) / (attended + owed + missed) >= 0.75)
    assert.ok((attended + owed - 1) / (attended + owed - 1 + missed) < 0.75)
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
