import assert from 'node:assert/strict'
import test from 'node:test'
import { joinCampus } from '../lib/campus/normalize'
import { homeQuestions } from '../lib/campus/questions'
import { CAMPUS_PARTS, type CampusState } from '../lib/campus/types'
import { followUpLines, openQuestions } from '../lib/suggestions'

const monday = new Date('2027-01-18T04:00:00Z')
const course = (title: string, percent: number) => ({
  code: title,
  title,
  faculty: null,
  marks: [],
  attendance: {
    attended: percent,
    total: 100,
    percent,
    canMiss: 0,
    mustAttend: percent < 75 ? 4 : 0,
  },
})

function student(patch: Partial<CampusState>) {
  const unread = { syncedAt: null, stale: true, error: null }
  const parts = Object.fromEntries(CAMPUS_PARTS.map(part => [part, unread]))
  return { ...joinCampus([]), sync: { parts }, ...patch } as CampusState
}

test('home questions lead with what is closest for this student', () => {
  const state = student({
    courses: [course('OPERATING SYSTEMS', 90), course('Computer Networks', 68)],
    exams: [
      {
        id: 'e',
        course: 'x',
        title: 'Computer Networks',
        kind: 'CAT 1',
        day: '2027-01-25',
        time: 570,
        venue: null,
        seat: null,
      },
    ],
    deadlines: [
      {
        id: 'd',
        course: 'OPERATING SYSTEMS',
        title: 'DA 1',
        day: '2027-01-19',
        time: null,
        done: false,
      },
      {
        id: 'f',
        course: 'Computer Networks',
        title: 'DA 0',
        day: '2027-01-18',
        time: null,
        done: true,
      },
    ],
  })
  assert.deepEqual(homeQuestions(state, monday), [
    'help me revise Computer Networks for CAT 1',
    'help me start the operating systems assignment due tomorrow',
    'how do I get Computer Networks back to 75%?',
    'what’s for breakfast?',
  ])
})

test('a student with nothing saved still gets four questions that fit the day', () => {
  assert.equal(new Set(homeQuestions(student({}), monday)).size, 4)
  assert.equal(openQuestions(new Date('2026-12-30T08:00:00Z'))[0], 'when do classes start again?')
})

test('follow-ups drop lines no student would send', () => {
  assert.deepEqual(
    followUpLines(
      '1. quiz me on deadlocks\n- “which other courses are close to 75%?”\n\ncan you check my timetable?\nplease share the question first\n1b, 2b, 3a, 4c\nquiz me on deadlocks'
    ),
    ['quiz me on deadlocks', 'which other courses are close to 75%?']
  )
  assert.deepEqual(
    followUpLines(
      'new: quiz me on deadlocks\nsaid: which course is lowest?\nnew: get the syllabus'
    ),
    ['quiz me on deadlocks', 'get the syllabus']
  )
  assert.deepEqual(
    followUpLines(
      String.raw`compare the \(x^9\) term with \(1/9!\)
work through \(\frac{a}{b}\) step by step`
    ),
    ['compare the x^9 term with 1/9!']
  )
  for (const nothing of ['', 'none', 'None.']) assert.deepEqual(followUpLines(nothing), [])
})

test('a suggestion to look up what was already asked for or shown is dropped', () => {
  const lines = [
    'find operating systems CAT-1 papers',
    'get the DBMS syllabus',
    'show my attendance in physics',
    'how do i solve deadlock questions',
  ].join('\n')
  assert.deepEqual(
    followUpLines(lines, [
      'operating system cat 1 paper please',
      'past papers',
      'syllabus DBMS BCSE302L',
    ]),
    ['show my attendance in physics', 'how do i solve deadlock questions']
  )
  assert.equal(followUpLines(lines).length, 3)
  assert.deepEqual(
    followUpLines('when’s the next machine drawing lab?\nwhat if i miss that lab?', [
      'your next machine drawing lab is on monday, 4 january, from 2:00 to 3:40 pm.',
    ]),
    ['what if i miss that lab?']
  )
})

test('no menu is suggested for days after the last published one', () => {
  const shown = 'getMessMenu {"availableDateRange":{"start":"2026-12-01","end":"2026-12-31"}}'
  const lines =
    'what’s for dinner tomorrow?\nshow the veg menu for January 4\nwhen was paneer last served?'
  assert.deepEqual(followUpLines(lines, [shown], '2026-12-31'), ['when was paneer last served?'])
  assert.equal(followUpLines(lines, [shown], '2026-12-20').length, 3)
})
