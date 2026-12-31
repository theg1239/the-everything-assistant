import assert from 'node:assert/strict'
import test from 'node:test'
import { calendarAnswers } from '../components/public/calendar-answers'
import { breakNames, countDays, termNow } from '../lib/data/academic-calendar'

test('the semester and what comes next follow the day', () => {
  const fall = termNow('2026-11-20')
  assert.match(fall, /^current semester: Fall 2026-27/)
  const vacation = termNow('2026-12-30')
  assert.match(vacation, /^current semester: Winter 2026-27/)
  assert.match(vacation, /Fall 2026-27, which began 6 July 2026 and ended with exams on 5 December/)
  assert.match(vacation, /right now: winter vacation 20 December 2026 to 3 January 2027/)
  assert.match(vacation, /no timetable classes meet until 4 January 2027/)
  assert.doesNotMatch(fall, /no timetable classes/)
  assert.match(vacation, /days off coming up: pongal .*tamil new year 14 April 2027\./)
  assert.doesNotMatch(vacation, /days off coming up:[^.]*riviera/)
  assert.match(vacation, /other dates coming up: .*riviera.*theory FAT begins 19 April 2027/)
  assert.doesNotMatch(termNow('2027-01-28'), /coming up:.*CAT 1/)
  assert.match(vacation, /tentative .*10 May 2027, fall semester 2027-28 5 July 2027/)
  assert.equal(termNow('2027-06-01'), '')
})

test('days left are counted once each, whatever is left out', () => {
  const range = { from: '2027-01-01', to: '2027-04-16' }
  assert.equal(countDays(range).days, 106)
  const { days, weekdays, byMonth, byDay } = countDays({ ...range, without: breakNames })
  assert.deepEqual([days, weekdays], [76, 58])
  assert.equal(
    Object.values(byMonth).reduce((sum, month) => sum + month.weekdays, 0),
    58
  )
  assert.equal(byMonth['2027-04']?.weekdays, 10)
  assert.equal(
    Object.values(byDay).reduce((sum, count) => sum + count, 0),
    76
  )
  const trip = { from: '2027-01-04', to: '2027-01-05' }
  assert.equal(countDays({ ...trip, otherDays: [trip, trip] }).days, 0)
})

test('the public calendar answers follow the dates that are left', () => {
  const answers = (day: string) =>
    calendarAnswers(new Date(day + 'T06:00:00Z'))
      .map(String)
      .join('\n')
  const newYear = answers('2026-12-31')
  assert.match(newYear, /CAT 1 is sunday,? 24 january to sunday,? 31 january 2027/)
  assert.match(newYear, /that is 12 days from today/)
  assert.match(newYear, /good friday, friday,? 26 march 2027/)
  assert.match(newYear, /winter vacation, sunday,? 20 december 2026 to sunday,? 3 january 2027/)
  const april = answers('2027-04-15')
  assert.doesNotMatch(april, /holidays are left/)
  assert.match(april, /fall semester 2027-28 on monday,? 5 july 2027/)
})
