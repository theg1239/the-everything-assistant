import assert from 'node:assert/strict'
import test from 'node:test'
import { overallAttendance } from '../lib/campus/brief'
import { campusFacts } from '../lib/campus/facts'
import { joinCampus, lectureRows, normalizePart } from '../lib/campus/normalize'
import { snapshotRows } from '../lib/campus/snapshot'
import { campusChanges } from '../lib/campus/changes'
import type { CampusPart, CampusState } from '../lib/campus/types'

const now = new Date('2026-12-27T18:31:00Z')
function table(part: CampusPart, headers: string[], ...rows: string[][]) {
  const data = normalizePart(part, { structured_data: { tables: [{ headers, rows }] } }, now)
  assert.ok(data)
  return data
}

test('the same course joins across proxy tables and saved snapshots, independent of row order', () => {
  const classes = table(
    'timetable',
    ['DAY', 'SLOT', 'COURSE', 'VENUE'],
    ['MON', 'A1', 'CSE1001', '401']
  )
  const attendance = table(
    'attendance',
    ['SUBJECT', 'FACULTY', 'CLASSES', 'PERCENTAGE'],
    ['MAT1011 - Calculus', 'Ravi', '20/22', '91%'],
    ['CSE1001 - Operating Systems', 'Lee', '7/10', '70%']
  )
  const marks = normalizePart(
    'marks',
    {
      structured_data: {
        courses: [
          {
            title: 'CSE1001 - Operating Systems',
            assessments: [
              { title: 'CAT1', maxMarks: '50', scoredMark: '42', weightagePercent: '15%' },
            ],
          },
        ],
      },
    },
    now
  )
  assert.ok(marks)
  const state = joinCampus([classes, attendance, marks])
  assert.equal(state.classes[0]?.title, 'Operating Systems')
  assert.equal(state.classes[0]?.start, 480)
  assert.deepEqual(state.courses[0], {
    code: 'CSE1001',
    title: 'Operating Systems',
    faculty: 'Lee',
    attendance: {
      attended: 7,
      total: 10,
      percent: 70,
      hoursPerSession: 1,
      canMiss: 0,
      mustAttend: 2,
    },
    marks: [{ name: 'CAT1', scored: 42, max: 50, weight: 15 }],
  })
  assert.equal(state.courses[1]?.attendance?.canMiss, 4)
  assert.equal(
    normalizePart(
      'attendance',
      { structured_data: { rows: [{ subject: 'abc', classes: '4/3' }] } },
      now
    ),
    null
  )
  assert.equal(
    normalizePart('marks', { success: false, structured_data: { courses: state.courses } }, now),
    null
  )
  assert.equal(
    normalizePart(
      'exams',
      { structured_data: { schedule: [{ code: 'MAT1011', examDate: '31-Feb-2026' }] } },
      now
    ),
    null
  )
})

test('facts use India midnight, merge overlapping classes for breaks and keep same-initial courses distinct', () => {
  const data = joinCampus([
    table(
      'timetable',
      ['DAY', 'TIME', 'COURSE', 'ROOM'],
      ['Mon', '08:00 - 10:00', 'CSE1001', '401'],
      ['Mon', '08:30 - 09:00', 'CSE1002', '101'],
      ['Mon', '11:00 - 12:00', 'CSE1001', '402']
    ),
    table(
      'attendance',
      ['SUBJECT', 'CLASSES'],
      ['CSE1001 - Operating Systems', '7/10'],
      ['CSE1002 - Open Source', '9/10']
    ),
    table(
      'da',
      ['INDEX', 'Subjects', 'STATUS', 'Next Pending DA'],
      ['1', 'Operating Systems', 'Pending', 'DA1 (in 3 days)']
    ),
    table(
      'exams',
      ['CODE', 'TITLE', 'DATE', 'TIME', 'VENUE', 'SEAT NO'],
      ['CSE1001', 'Operating Systems', '29-Dec-2026', '02:30 PM', '201', '12']
    ),
    table(
      'marks',
      ['COURSE', 'TITLE', 'MAX', 'SCORED'],
      ['CSE1001', 'CAT1', '50', '0'],
      ['CSE1002', 'CAT1', '50', '-']
    ),
    table('leave', ['FROM', 'TO', 'STATUS'], ['28-Dec-2026', '29-Dec-2026', 'APPROVED']),
    { dues: 0 },
  ])
  assert.equal(data.deadlines[0]?.day, '2026-12-31')
  const facts = campusFacts(data as CampusState, now, [])
  const values = Object.fromEntries(facts.map(f => [f.name, f.value]))
  assert.equal(Object.keys(values).length, facts.length)
  assert.ok(facts.every(f => /^[a-z][a-z0-9_]{0,31}$/.test(f.name)))
  assert.equal(values.next_minutes, 479)
  assert.equal(values.next_room, '401')
  assert.equal(values.today_count, 3)
  assert.equal(values.gap_minutes, 60)
  assert.equal(values.cse1001_percent, 70)
  assert.equal(values.cse1002_percent, 90)
  assert.equal(values.cse1001_cat1_score, 0)
  assert.equal(values.cse1002_cat1_score, undefined)
  assert.equal(values.library_dues, 0)
  assert.ok(Object.values(values).includes('approved'))
  assert.ok(Object.values(values).includes('2:30 pm'))
  assert.ok(Object.values(values).includes('3 days'))
})

test('a first read, reordering and identical data are silent, a moved exam has one change', () => {
  const headers = ['COURSE', 'DATE', 'VENUE']
  const old = table(
    'exams',
    headers,
    ['CSE1001', '10-Oct-2025', '101'],
    ['MAT1011', '11-Oct-2025', '102']
  )
  const moved = table(
    'exams',
    headers,
    ['MAT1011', '11-Oct-2025', '102'],
    ['CSE1001', '12-Oct-2025', '103']
  )
  assert.deepEqual(campusChanges(null, old), [])
  assert.deepEqual(campusChanges(moved, moved), [])
  assert.deepEqual(campusChanges(old, moved), [
    {
      kind: 'exam',
      course: 'CSE1001',
      text: 'CSE1001 exam changed from 2025-10-10, 101 to 2025-10-12, 103.',
    },
  ])
})

test('a holiday removes that day’s classes and keeps the next class in India time', () => {
  const state = joinCampus([
    table(
      'timetable',
      ['DAY', 'TIME', 'COURSE', 'ROOM'],
      ['Mon', '08:00 - 08:50', 'CSE1001', '401'],
      ['Tue', '08:00 - 08:50', 'CSE1001', '101']
    ),
    table('calendar', ['DATE', 'OCCASION'], ['2026-12-28', 'Holiday']),
  ])
  const facts = Object.fromEntries(
    campusFacts(state as CampusState, now, []).map(f => [f.name, f.value])
  )
  assert.equal(facts.today_count, 0)
  assert.equal(facts.next_day_off_in, 'today')
  assert.equal(facts.next_minutes, 1440 + 479)
  assert.equal(facts.next_room, '101')
})

test('course pages preserve the outline without dating copied or bulk uploads', () => {
  const raw = {
    structured_data: {
      tables: [
        {
          headers: ['INDEX', 'DATE', 'MODULE', 'TOPIC', 'REF COUNT'],
          rows: [
            ['1', '27-12-2025', '10', 'Last_year', '1'],
            ['2', '27-12-2026', '3', 'scheduling', '1'],
            ['3', '27-12-2026', '3', 'scheduling', '1'],
            ['4', '27-12-2026', '3', 'scheduling', '1'],
            ['5', '27-12-2026', '2', 'critical_section', '1'],
            ['6', '04-12-2026', '1', 'Process__management', '2'],
            ['7', '26-12-2026', '4', 'scheduling', '0'],
            ['8', '01-12-2026', '1', 'Before term', '1'],
          ],
        },
      ],
    },
  }
  const lectures = lectureRows('CSE1001', raw, now)
  assert.deepEqual(
    lectures.map(l => [l.topic, l.day]),
    [
      ['scheduling', '2026-12-26'],
      ['Process management', '2026-12-04'],
      ['Before term', null],
      ['critical section', null],
      ['scheduling', null],
      ['Last year', null],
    ]
  )
  assert.deepEqual(normalizePart('lectures', { structured_data: { lectures } }, now), { lectures })
})

test('attendance reads the table as printed and counts a lab on its own', () => {
  const headers = [
    'Index',
    'Subject',
    'Type',
    'Faculty Name',
    'Classes Attended',
    'Percentage',
    '75% Alert',
  ]
  const { courses } = table(
    'attendance',
    headers,
    ['1', 'Machines', 'Embedded Theory', 'Ravi', '8/9', '89%', 'Can miss 1 class(es)'],
    ['2', 'Machines', 'Embedded Lab', 'Lee', '12/12', '100%', 'Can miss 2 lab(s)'],
    ['3', 'Drawing', 'Lab Only', 'Lee', '4/8', '50%', 'Attend 4 more lab(s)']
  )
  assert.deepEqual(
    courses?.map(c => [c.code, c.attendance?.canMiss, c.attendance?.mustAttend]),
    [
      ['Machines', 1, 0],
      ['Machines lab', 2, 0],
      ['Drawing', 0, 4],
    ]
  )
})

test('holidays read their reason once and fall back to their type', () => {
  assert.deepEqual(
    table(
      'calendar',
      ['In', 'Date', 'Day', 'Type', 'Reason'],
      ['2 days', '30 Dec 2026', 'Wednesday', 'Holiday', 'Winter Vacation; Winter Vacation'],
      ['3 days', '31 Dec 2026', 'Thursday', 'No Instructional Day', '-']
    ).daysOff,
    [
      { day: '2026-12-30', name: 'Winter Vacation' },
      { day: '2026-12-31', name: 'No Instructional Day' },
    ]
  )
})

test('new marks keep the course on each table even when the display text disagrees', () => {
  const headers = ['Title', 'Max Marks', 'Scored Mark']
  const structured_data = {
    schema: 2,
    messages: ['Wrong course', '20.00/25'],
    tables: [
      { heading: 'Machines', total: '12.00/15', headers, rows: [['CAT-1', '50', '40']] },
      { heading: 'Drawing', total: '8.00/10', headers, rows: [['Quiz', '10', '8']] },
    ],
  }
  const marks = normalizePart('marks', { structured_data }, now)
  assert.deepEqual(
    marks?.courses?.map(c => [c.title, c.marks[0]?.scored]),
    [
      ['Machines', 40],
      ['Drawing', 8],
    ]
  )
  const empty = { schema: 2, messages: ['No data found'] }
  assert.equal(normalizePart('marks', { structured_data: empty }, now), null)
  assert.deepEqual(normalizePart('marks', { structured_data: { schema: 2, empty: true } }, now), {
    courses: [],
  })
})

test('only old saved pages read tables from display text', () => {
  const saved = { command: 'profile', summary: 'FIELD │ VALUE\nName │ Student' }
  assert.equal(snapshotRows(saved)[0]?.title, 'Name')
  assert.deepEqual(snapshotRows({ ...saved, structured_data: { schema: 2 } }), [])
  assert.equal(normalizePart('marks', { success: true, output: 'No data found' }, now), null)
})

test('saved marks from before table headings still show the right course', () => {
  const headers = ['Title', 'Max Marks', 'Weightage %', 'Status', 'Scored Mark', 'Weightage Mark']
  const marks = normalizePart(
    'marks',
    {
      structured_data: {
        messages: [
          'No Data Found for Drawing',
          'Machines',
          '12.00/15',
          'Lean Manufacturing',
          '8.00/10',
          'Course not included in GPA/CGPA',
          'Yoga',
        ],
        tables: [
          { headers, rows: [['CAT-1', '50', '15', 'Present', '40', '12']] },
          { headers, rows: [['Quiz', '10', '10', 'Present', '8', '8']] },
        ],
      },
    },
    now
  )
  assert.deepEqual(
    marks?.courses?.map(c => [c.title, c.marks[0]?.name, c.marks[0]?.scored]),
    [
      ['Machines', 'CAT-1', 40],
      ['Lean Manufacturing', 'Quiz', 8],
    ]
  )
})

test('nothing published yet is an answer, an unreadable table is not', () => {
  const said = (part: CampusPart, line: string) =>
    normalizePart(part, { structured_data: { messages: [line] } }, now)
  assert.deepEqual(said('exams', 'No exams scheduled yet. Try checking VTOP.'), { exams: [] })
  assert.deepEqual(said('marks', '\u001b[1;31mNo Data Found\u001b[0m'), { courses: [] })
  assert.deepEqual(said('messages', 'No class messages found'), { messages: [] })
  assert.equal(said('exams', 'something else'), null)
  assert.equal(
    normalizePart(
      'exams',
      {
        structured_data: {
          messages: ['No exams found'],
          tables: [{ headers: ['A'], rows: [['b']] }],
        },
      },
      now
    ),
    null
  )
})

test('chat gives the whole sessions a student can miss or needs to attend at 75%', async () => {
  const { campusBrief } = await import('../lib/campus/brief')
  const { CAMPUS_PARTS } = await import('../lib/campus/types')
  const data = joinCampus([
    table(
      'attendance',
      ['Subject', 'Type', 'Classes Attended'],
      ['Machines', 'Theory', '8/8'],
      ['Machines', 'Embedded Lab', '8/8'],
      ['Drawing', 'Lab Only', '4/4'],
      ['Drawing', 'Lab Only', '4/4'],
      ['Statistics', 'Theory', '9/12'],
      ['Mechanics', 'Lab Only', '5/8']
    ),
  ])
  const parts = Object.fromEntries(
    CAMPUS_PARTS.map(part => [part, { syncedAt: now.toISOString() }])
  )
  const brief = campusBrief({ ...data, sync: { parts } } as CampusState, now)
  const advice = Object.fromEntries(brief!.courses.map(c => [c.title, c.attendance]))
  assert.match(advice.Machines!, /can miss 2 classes/)
  assert.match(advice['Machines lab']!, /2 hours per lab.*can miss 1 lab/)
  assert.match(advice.Drawing!, /can miss 1 lab/)
  assert.match(advice.Statistics!, /can miss 0 classes/)
  assert.match(advice.Mechanics!, /can miss 0 labs.*attend 2 labs/)
  const later = new Date(+now + 20 * 3_600_000)
  assert.equal(brief!.outOfDate, undefined)
  assert.deepEqual(campusBrief({ ...data, sync: { parts } } as CampusState, later)!.outOfDate, [
    'attendance',
    'da',
    'messages',
  ])
})

test('overall attendance adds the hours, and credits come with the cgpa', () => {
  const held = [
    [8, 9],
    [9, 12],
    [8, 8],
    [6, 9],
    [11, 11],
    [5, 5],
    [6, 8],
  ].map(([attended, total]) => ({ attendance: { attended, total } as never }))
  assert.equal(overallAttendance(held), '53/62 hours (85.5%)')
  assert.equal(overallAttendance([{ attendance: null }]), undefined)
  const lines = ['Credits Registered: 92.0', 'Credits Earned: 89.0', 'CGPA: 8.12']
  const saved = {
    command: 'cgpa',
    structured_data: { schema: 2, cgpa: '8.12', messages: lines },
  }
  const credits = { registered: 92, earned: 89 }
  assert.deepEqual(normalizePart('cgpa', saved, new Date()), { cgpa: 8.12, credits })
  assert.deepEqual(
    normalizePart('cgpa', { command: 'cgpa', summary: lines.join('\n') }, new Date()),
    { cgpa: 8.12, credits }
  )
})

test('an official holiday has no classes even when VTOP does not list it', () => {
  const slot = {
    weekday: 1,
    start: 600,
    end: 650,
    title: 'Networks',
    course: 'CSE1004',
    room: '401',
  }
  const state = joinCampus([]) as CampusState
  const count = (day: string) =>
    campusFacts({ ...state, classes: [slot] } as unknown as CampusState, new Date(day)).find(
      fact => fact.name === 'today_count'
    )?.value
  assert.equal(count('2027-03-15T02:00:00Z'), 1)
  assert.equal(count('2027-03-22T02:00:00Z'), 0)
})
