import assert from 'node:assert/strict'
import { test } from 'node:test'
import { floorOf, waitLabel } from '../components/hub/schedule'

test('waits read as hours and minutes', () => {
  assert.deepEqual([-5, 0, 1, 60, 82].map(waitLabel), ['now', 'now', 'in 1 min', 'in 1 hr', 'in 1 hr 22 min'])
})

test('the storey comes from the room number, not the building name', () => {
  assert.deepEqual(
    ['SJT 402', 'SJT402', 'TT-G05', 'PRP 118A', 'MB 1204', 'Anna Auditorium', undefined].map(floorOf),
    [4, 4, 0, 1, 12, undefined, undefined]
  )
})
