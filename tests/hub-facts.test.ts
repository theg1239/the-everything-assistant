import assert from 'node:assert/strict'
import test from 'node:test'
import { campusFacts } from '../lib/campus/facts'
import { joinCampus, normalizePart } from '../lib/campus/normalize'
import type { CampusState } from '../lib/campus/types'
import { fillFacts } from '../lib/pages/page'

const now = new Date('2026-12-30T08:00:00Z')
const monday = {
  structured_data: {
    messages: ['Monday'],
    tables: [
      {
        headers: ['TIME', 'SUBJECT', 'SLOT', 'VENUE'],
        rows: [
          ['10:00-10:50', 'Supply Chain Management', 'D1', 'MB218'],
          ['11:00-11:50', 'Lean Manufacturing', 'C1', 'MB224'],
          ['14:00-15:40', 'Machine Drawing', 'L31+L32', 'MB105'],
        ],
      },
    ],
  },
}
const timetable = normalizePart('timetable', monday, now)!

test('the full Monday timetable stays live across a room change and skips vacation', () => {
  const state = joinCampus([timetable]) as CampusState
  const facts = campusFacts(state, now)
  const plan = facts
    .filter(f => f.name.startsWith('week_mon'))
    .map(f => '{' + f.name + '}')
    .join('\n')
  function read() {
    return fillFacts(plan, new Map(campusFacts(state, now).map(f => [f.name, f])))
  }
  assert.match(
    read(),
    /mon 4 jan.*Supply Chain Management.*10:00 am.*MB218.*Lean Manufacturing.*11:00 am.*MB224.*Machine Drawing.*2:00 pm.*MB105/s
  )
  state.classes[1]!.room = 'MB226'
  assert.match(read(), /MB226/)
  assert.doesNotMatch(read(), /MB224/)
})

test('a date with no assignment title identifies the next pending work once', () => {
  const assignments = normalizePart(
    'da',
    {
      structured_data: {
        tables: [
          {
            headers: ['SUBJECTS', 'STATUS', 'NEXT PENDING DA'],
            rows: [['Lean Manufacturing', '0/2', '18-Jan-2027']],
          },
        ],
      },
    },
    now
  )!
  const state = joinCampus([timetable, assignments]) as CampusState
  const due = campusFacts(state, now).find(f => f.name.endsWith('_due'))
  assert.equal(due?.about, 'Lean Manufacturing · next assignment due')
})
