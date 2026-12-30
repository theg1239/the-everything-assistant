import assert from 'node:assert/strict'
import test from 'node:test'
import { termNow } from '../lib/data/academic-calendar'

test('the semester and what comes next follow the day', () => {
  const fall = termNow('2026-11-20')
  assert.match(fall, /^current semester: Fall 2026-27/)
  const vacation = termNow('2026-12-30')
  assert.match(vacation, /^current semester: Winter 2026-27/)
  assert.match(vacation, /Fall 2026-27, which began 6 July 2026 and ended with exams on 5 December/)
  assert.match(vacation, /right now: winter vacation 20 December 2026 to 3 January 2027/)
  assert.match(vacation, /no timetable classes meet until 4 January 2027/)
  assert.doesNotMatch(fall, /no timetable classes/)
  assert.match(vacation, /coming up: pongal .*theory FAT begins 19 April 2027/)
  assert.doesNotMatch(termNow('2027-01-28'), /coming up:.*CAT 1/)
  assert.equal(termNow('2027-06-01'), '')
})
