import assert from 'node:assert/strict'
import test from 'node:test'
import { papers } from '../components/artifacts/papers'
import type { ToolCall } from '../lib/chat-message'
import { yearsHeld } from '../lib/papers/held-in'
import { mergePapers } from '../lib/papers/merge'
import { oncePerSitting } from '../lib/papers/same-paper'
import { spread } from '../lib/papers/spread'

const paper = (id: string, examType: string, year = '2024-2025', metadata = 'Winter') => ({
  courseCode: 'BCSE303L',
  title: 'Operating Systems',
  url: 'https://example.test/' + id,
  examType,
  year,
  metadata,
})
const search = (id: string, args: object, found: object[], code = 'BCSE303L'): ToolCall => ({
  toolCallId: id,
  toolName: 'findPastPapers',
  state: 'result',
  args: { course: code, ...args },
  result: { success: true, courses: found.length ? [{ code }] : [], papers: found },
})

test('searches for one course become one card that opens on the exam asked for', () => {
  const cat = paper('cat', 'CAT-1')
  const cards = mergePapers([
    search('a', {}, [paper('fat', 'FAT'), cat]),
    { toolCallId: 'm', toolName: 'getMessMenu', state: 'result' },
    search('b', { examType: 'CAT-1' }, [cat]),
    search('c', { examType: 'CAT-1' }, [{ ...cat, courseCode: 'BMAT201L' }], 'BMAT201L'),
  ])
  assert.deepEqual(
    cards.map(card => card.toolCallId),
    ['a', 'm', 'c']
  )
  const card = papers.parse(cards[0]!.result)
  assert.deepEqual(
    card.items.map(item => item.exam),
    ['CAT-1', 'FAT']
  )
  assert.equal(card.exam, 'CAT-1')
  assert.equal(card.total, 2)
})

test('a card opens on a year only when one year was asked for', () => {
  const found = [paper('1', 'FAT', '2025'), paper('2', 'FAT', '2026')]
  const opened = (args: object) =>
    papers.parse(mergePapers([search('a', args, found)])[0]!.result).year
  assert.equal(opened({ year: '2025' }), '2025')
  assert.equal(opened({ year: '2025', lastYear: '2025' }), '2025')
  assert.equal(opened({ year: '2025', lastYear: '2026' }), '')
})

test('a search narrowed to fewer courses replaces the wide one', () => {
  const wide = search('a', {}, [paper('1', 'FAT'), paper('2', 'FAT')])
  Object.assign(wide.result as object, { courses: [{ code: 'BMAT202L' }, { code: 'PMAT501L' }] })
  const cards = mergePapers([
    wide,
    search('b', {}, [paper('3', 'FAT')], 'PMAT501L'),
    search('c', { examType: 'CAT-1' }, []),
  ])
  assert.deepEqual(
    cards.map(card => [card.toolCallId, papers.parse(card.result).total]),
    [['b', 1]]
  )
})

test('two exams asked for, or an exam with no papers, open on all of them', () => {
  const both = mergePapers([
    search('a', { examType: 'CAT-1' }, [paper('1', 'CAT-1')]),
    search('b', { examType: 'FAT' }, [paper('2', 'FAT')]),
  ])
  assert.equal(both.length, 1)
  assert.equal(papers.parse(both[0]!.result).exam, '')
  const none = mergePapers([search('a', { examType: 'CAT-2' }, [paper('2', 'FAT')])])
  assert.equal(papers.parse(none[0]!.result).exam, '')
})

test('a paper is listed under the calendar year it was held in', () => {
  assert.deepEqual(yearsHeld('2024-2025', 'Winter Semester'), ['2025'])
  assert.deepEqual(yearsHeld('2024-25', 'Fall'), ['2024'])
  assert.deepEqual(yearsHeld('2024-2025'), ['2024', '2025'])
  assert.deepEqual(yearsHeld('2023'), ['2023'])
  assert.deepEqual(yearsHeld('2023-2093', 'CSI2002 CAT-2'), ['2023'])
  const { items } = papers.parse({ papers: [paper('1', 'FAT')] })
  assert.deepEqual(items[0]?.years, ['2025'])
})

test('another exam asked for by course code keeps the first exam’s papers for that course', () => {
  const wide = search('a', { examType: 'CAT-2' }, [
    paper('1', 'CAT-2'),
    { ...paper('2', 'CAT-2'), courseCode: 'CSE2005' },
  ])
  Object.assign(wide.result as object, { courses: [{ code: 'BCSE303L' }, { code: 'CSE2005' }] })
  const [card] = mergePapers([wide, search('b', { examType: 'CAT-1' }, [paper('3', 'CAT-1')])])
  const { items } = papers.parse(card!.result)
  assert.deepEqual(items.map(item => item.exam).sort(), ['CAT-1', 'CAT-2'])
})

test('one sitting listed by two collections counts once, and the copy with answers stays', () => {
  const listed = (source: string, year: string, metadata: string, note?: string) => ({
    ...paper(source + year + metadata + note, 'CAT-1', year, metadata),
    source,
    note,
  })
  const answered = listed('ExamCooker', '2025', 'B1 Fall', 'with answers')
  const otherSlot = listed('', '2025-2026', 'B2 Fall')
  const otherCampus = listed('', '2025-2026', 'B1 Fall Chennai')
  const noSlot = [listed('ExamCooker', '2025', 'Fall'), listed('', '2025-2026', 'Fall')]
  const twoSets = [
    listed('', '2024-2025', 'C1 Winter', 'x'),
    listed('', '2024-2025', 'C1 Winter', 'y'),
  ]
  assert.deepEqual(
    oncePerSitting([
      listed('', '2025-2026', 'B1 Fall'),
      answered,
      otherSlot,
      otherCampus,
      ...noSlot,
      ...twoSets,
    ]),
    [answered, otherSlot, otherCampus, ...noSlot, ...twoSets]
  )
})

test('a sample of papers takes every exam in turn', () => {
  const all = [1, 2, 3, 4].map(n => paper('c' + n, 'CAT-1')).concat(paper('f', 'FAT'))
  assert.deepEqual(
    spread(all, 3).map(({ url }) => url.at(-1)),
    ['1', '2', 'f']
  )
  assert.equal(spread(all, 20).length, 5)
})
