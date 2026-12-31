import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { planHash, readPlanHash } from '../lib/planner/link'
import { courseLists, isListed, readOffered, type Section } from '../lib/planner/offered'
import { anyHours, openChoices, planWeeks, type Pick } from '../lib/planner/plan'
import { planFromRequest } from '../lib/planner/request'
import { isSlot, meetingsOf, slotNames } from '../lib/planner/slots'

const section = (slot: string, faculty: string, lab?: string): Section => ({
  slot,
  faculty,
  room: 'SJT101',
  lab: lab ? { slot: lab, room: 'SJT201' } : undefined,
})
const pick = (code: string, sections: Section[], part: Partial<Pick> = {}): Pick => ({
  code,
  title: code,
  sections,
  faculty: [],
  slots: [],
  labs: [],
  ...part,
})
const slotsOf = (picks: Pick[], hours = anyHours) =>
  planWeeks(picks, hours).weeks.map(week => week.courses.map(c => c.sections[0]!.slot).join(' '))

const list = (id: string) => readOffered(JSON.parse(readFileSync(`public/ffcs/${id}.json`, 'utf8')))

test('a lab clashes with theory it overlaps, not only with its own name', () => {
  assert.deepEqual(
    slotsOf([pick('os', [section('A1', 'Rao')]), pick('lab', [section('L1+L2', 'Nair')])]),
    []
  )
  assert.deepEqual(
    slotsOf([pick('os', [section('A1', 'Rao')]), pick('lab', [section('L3+L4', 'Nair')])]),
    ['A1 L3+L4']
  )
})

test('wanted faculty come first, in the order they were chosen', () => {
  const sections = [section('A1', 'Rao'), section('B1', 'Nair'), section('C1', 'Iyer')]
  assert.deepEqual(slotsOf([pick('os', sections, { faculty: ['Iyer', 'Nair'] })]), [
    'C1',
    'B1',
    'A1',
  ])
})

test('people teaching at the same time share one timetable, favourite first', () => {
  const { weeks } = planWeeks(
    [pick('os', [section('A1', 'Rao'), section('A1', 'Nair')], { faculty: ['Nair'] })],
    anyHours
  )
  assert.equal(weeks.length, 1)
  assert.deepEqual(
    weeks[0]!.courses[0]!.sections.map(s => s.faculty),
    ['Nair', 'Rao']
  )
})

test('hours and days off are kept, and the reason is given when nothing fits', () => {
  const os = pick('os', [section('A1', 'Rao'), section('A2', 'Rao')])
  assert.deepEqual(slotsOf([os], { ...anyHours, from: 9 * 60 }), ['A2'])
  assert.match(planWeeks([os], { ...anyHours, off: [0] }).problem!.text, /^os has nothing within/)
  const clash = planWeeks(
    [pick('os', [section('A1', 'Rao')]), pick('cn', [section('A1', 'Nair')])],
    anyHours
  )
  assert.deepEqual(clash.problem, { text: 'os and cn always clash.', codes: ['os', 'cn'] })
  const late = planWeeks([os, pick('cn', [section('A1', 'Nair'), section('A2', 'Nair')])], {
    ...anyHours,
    from: 9 * 60,
  })
  assert.equal(late.problem!.text, 'os and cn clash with these hours or choices.')
})

test('slots and people that leave no whole timetable are closed', () => {
  const picks = [
    pick('os', [section('A1', 'Rao'), section('B1', 'Iyer')]),
    pick('cn', [section('A1', 'Nair')]),
  ]
  const { open, faculty } = openChoices(picks, anyHours, 'os')
  assert.deepEqual([...open], ['B1'])
  assert.deepEqual([...faculty], ['Iyer'])
})

test('only the published semester has sections', () => {
  for (const asked of ['winter', 'winter 2026-27', 'winter 2027', '2026-27'])
    assert.ok(isListed(asked), asked)
  for (const asked of ['fall', 'upcoming fall 2027', 'winter 2025-26', 'summer 2027'])
    assert.ok(!isListed(asked), asked)
})

test('every published section has known slots and no course appears twice', () => {
  for (const { id } of courseLists) {
    const offered = list(id)
    assert.equal(new Set(offered.map(c => c.code)).size, offered.length)
    for (const { code, sections } of offered)
      for (const { slot, lab } of sections)
        for (const name of slotNames(slot + '+' + (lab?.slot ?? '')))
          assert.ok(isSlot(name), `${id} ${code} ${name}`)
  }
})

test('theory is offered with the same person’s lab in the other half of the day', () => {
  const dsa = list('scope').find(course => course.code === 'BCSE202L')!
  assert.equal(dsa.labCode, 'BCSE202P')
  for (const { slot, lab } of dsa.sections)
    assert.equal(meetingsOf(slot)[0]!.start < 780, meetingsOf(lab!.slot)[0]!.start >= 780)
})

test('a plan asked for in chat opens as the same plan', async () => {
  const result = await planFromRequest(
    {
      school: 'scope',
      intake: '2024 or earlier',
      courses: [
        { course: 'data structures', faculty: ['satyajit'] },
        { course: 'BCSE301L' },
        { course: 'underwater basket weaving' },
      ],
    },
    async id => list(id)
  )
  assert.ok(result.success)
  assert.ok(result.fits > 0)
  assert.deepEqual(result.notListed, ['underwater basket weaving'])
  const saved = readPlanHash(result.planner.split('#')[1]!)!
  assert.deepEqual(
    saved.courses.map(c => [c.code, c.faculty]),
    [
      ['BCSE202L', ['Satyajit Das']],
      ['BCSE301L', []],
    ]
  )
  assert.equal(planHash(saved), result.planner.split('#')[1])
  assert.equal(readPlanHash('#not a plan'), null)
})
