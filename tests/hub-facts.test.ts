import assert from 'node:assert/strict'
import test from 'node:test'
import { campusFacts } from '../lib/campus/facts'
import { joinCampus, normalizePart } from '../lib/campus/normalize'
import { snapshotRows } from '../lib/campus/snapshot'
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

test('classes left skip the vacation, holidays and CAT weeks, and say how many can be missed', () => {
  const attendance = normalizePart(
    'attendance',
    {
      structured_data: {
        tables: [
          {
            headers: ['SUBJECT', 'TYPE', 'CLASSES ATTENDED'],
            rows: [
              ['Lean Manufacturing', 'Theory', '6/9'],
              ['Machine Drawing', 'Lab Only', '8/8'],
            ],
          },
        ],
      },
    },
    now
  )!
  const facts = campusFacts(joinCampus([timetable, attendance]) as CampusState, now)
  const value = (end: string) => facts.filter(f => f.about.includes(end)).map(f => f.value)
  assert.deepEqual(value('classes still to come'), [12])
  assert.deepEqual(value('you can miss to the last theory class'), [2])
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

test('saved rows keep rooms under the right day and label attendance and submission counts', () => {
  const rows = snapshotRows({
    command: 'timetable',
    summary: 'Monday\nTuesday\n──────',
    structured_data: {
      messages: ['Monday', 'Tuesday'],
      tables: [
        ...monday.structured_data.tables,
        {
          headers: ['TIME', 'SUBJECT', 'VENUE'],
          rows: [['09:00-09:50', 'Statistics', 'MB102']],
        },
      ],
    },
  })
  assert.equal(rows[0]?.heading, 'monday')
  assert.equal(rows[3]?.heading, 'tuesday')
  assert.equal(rows[3]?.title, 'Statistics')
  assert.match(rows[3]!.details.join(' '), /MB102/)
  assert.doesNotMatch(JSON.stringify(rows), /─/)
  const attendance = snapshotRows({
    command: 'attendance',
    summary: '──────',
    structured_data: {
      tables: [
        {
          headers: ['INDEX', 'SUBJECT', 'CLASSES ATTENDED', 'PERCENTAGE'],
          rows: [['1', 'Lean Manufacturing', '6/9', '67%']],
        },
      ],
    },
  })
  assert.equal(attendance[0]?.title, 'Lean Manufacturing')
  assert.match(attendance[0]!.details.join(' '), /6\/9.*67%/)
  const assignments = snapshotRows({
    command: 'da',
    summary: '──────',
    structured_data: {
      tables: [
        {
          headers: ['SUBJECTS', 'STATUS', 'NEXT PENDING DA'],
          rows: [['Lean Manufacturing', '0/2', '18-Jan-2027']],
        },
      ],
    },
  })
  assert.deepEqual(assignments[0]?.details, ['submitted 0/2', 'next due 18-Jan-2027'])
})
