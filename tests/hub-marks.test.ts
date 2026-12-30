import assert from 'node:assert/strict'
import test from 'node:test'
import { applyMarks, changedMarks } from '../lib/dream/marks'
import type { PageMarks } from '../lib/campus/types'

test('two tabs can tick tasks, answer questions and retry without losing other progress', () => {
  const opened: PageMarks = { ticks: { calculus: true }, answers: { sum: '3' }, inputs: { x: 2 } }
  const first = changedMarks(opened, {
    ticks: { calculus: true, algorithms: true },
    answers: { sum: '3', search: '14' },
    inputs: { x: 2, y: 8 },
  })
  const second = changedMarks(opened, {
    ticks: { calculus: false, programming: true },
    answers: {},
    inputs: { x: NaN },
  })
  const saved = applyMarks(applyMarks(opened, first), second)
  assert.deepEqual(saved, {
    ticks: { calculus: false, algorithms: true, programming: true },
    answers: { search: '14' },
    inputs: { y: 8 },
  })
  assert.deepEqual(applyMarks(saved, second), saved)
})
