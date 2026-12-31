import assert from 'node:assert/strict'
import test from 'node:test'
import { cgpaToPercentage, cumulativeCgpa, roundUpTwo, semesterGpa } from '../lib/campus/grades'
import { relativeGrade, roundUpWhole } from '../lib/campus/relative-grading'

test('roundUpTwo keeps exact two-decimal values safe from floating-point drift', () => {
  for (let k = 0; k <= 1000; k++) {
    const exact = k / 100
    assert.equal(roundUpTwo(exact), exact)
  }
  assert.equal(roundUpTwo(8.14), 8.14)
  assert.equal(roundUpTwo(9.29), 9.29)
  assert.equal(roundUpTwo(0.1 + 0.2), 0.3)
  assert.equal(Object.is(roundUpTwo(0), 0), true)
  assert.equal(roundUpTwo(-2), 0)
  assert.equal(roundUpTwo(Number.NaN), 0)
})

test('roundUpTwo rounds fractional remainders up to two decimals', () => {
  assert.equal(roundUpTwo(127 / 14), 9.08)
  assert.equal(roundUpTwo(29 / 3), 9.67)
  assert.equal(roundUpTwo(71 / 8), 8.88)
  assert.equal(roundUpTwo(9.0001), 9.01)
  assert.equal(roundUpTwo(42 / 4.5), 9.34)
})

test('cgpaToPercentage multiplies rounded-up CGPA by 10 without float noise', () => {
  assert.equal(cgpaToPercentage(9.08), 90.8)
  assert.equal(cgpaToPercentage(127 / 14), 90.8)
  assert.equal(cgpaToPercentage(8.14), 81.4)
  assert.equal(cgpaToPercentage(1.14), 11.4)
  assert.equal(cgpaToPercentage(10), 100)
  assert.equal(cgpaToPercentage(0), 0)
})

test('semesterGpa and cumulativeCgpa round up to two decimals', () => {
  const term = semesterGpa([
    { credits: 4, grade: 'A' },
    { credits: 3, grade: 'S' },
    { credits: 3, grade: 'B' },
    { credits: 3, grade: 'A' },
    { credits: 1, grade: 'S' },
  ])
  assert.equal(term.credits, 14)
  assert.equal(term.earned, 127)
  assert.equal(term.value, 9.08)

  assert.equal(cumulativeCgpa(8.5, 40, term.earned, term.credits), 8.65)
  assert.equal(cumulativeCgpa(8.14, 20, 0, 0), 8.14)
  assert.equal(cumulativeCgpa(0, 20, term.earned, term.credits), undefined)
  assert.equal(cumulativeCgpa(8.5, 0, term.earned, term.credits), undefined)
  assert.equal(cumulativeCgpa(10.5, 20, term.earned, term.credits), undefined)
})

test('roundUpWhole rounds totals up to the next whole number safely', () => {
  assert.equal(roundUpWhole(84), 84)
  assert.equal(roundUpWhole(84.01), 85)
  assert.equal(roundUpWhole(84.4), 85)
  assert.equal(roundUpWhole(83.7 + 0.1 + 0.2), 84)
  assert.equal(roundUpWhole(0), 0)
  assert.equal(roundUpWhole(-5), 0)
  assert.equal(roundUpWhole(105), 100)
})

test('relativeGrade computes standard bands and rounds total up first', () => {
  const res = relativeGrade({ mean: 72, sd: 12, total: 82 })
  assert.equal(res.grade, 'A')
  assert.equal(res.points, 9)
  assert.equal(res.passMark, 48)
  assert.equal(res.sFallback, false)
  assert.deepEqual(
    res.bands.map(({ grade, min, max }) => [grade, min, max]),
    [
      ['S', 90, 100],
      ['A', 78, 89],
      ['B', 66, 77],
      ['C', 60, 65],
      ['D', 54, 59],
      ['E', 48, 53],
      ['F', 0, 47],
    ]
  )

  assert.equal(relativeGrade({ mean: 72, sd: 12, total: 89.1 }).grade, 'S')
  assert.equal(relativeGrade({ mean: 72, sd: 12, total: 47.1 }).grade, 'E')
  assert.equal(relativeGrade({ mean: 72, sd: 12, total: 47 }).grade, 'F')
})

test('relativeGrade enforces S minimum 90, S above 90, and S top-5% fallback', () => {
  const lowMean = relativeGrade({ mean: 65, sd: 10, total: 85 })
  assert.equal(lowMean.bands[0]?.min, 90)
  assert.equal(lowMean.bands[1]?.max, 89)
  assert.equal(lowMean.grade, 'A')

  const highCutoff = relativeGrade({ mean: 75, sd: 12, total: 92 })
  assert.equal(highCutoff.bands[0]?.min, 93)
  assert.equal(highCutoff.grade, 'A')
  assert.equal(relativeGrade({ mean: 75, sd: 12, total: 93 }).grade, 'S')

  const fallback = relativeGrade({ mean: 92, sd: 10, total: 99 })
  assert.equal(fallback.sFallback, true)
  assert.equal(fallback.bands[0]?.min, null)
  assert.equal(fallback.bands[0]?.fallback, 'top-5-percent')
  assert.equal(fallback.bands[1]?.max, 100)
  assert.equal(fallback.grade, 'A')
})

test('relativeGrade caps theory pass mark at 50 and handles fractional cutoffs', () => {
  const capped = relativeGrade({ mean: 80, sd: 5, total: 50 })
  assert.equal(capped.passMark, 50)
  assert.equal(capped.grade, 'E')
  assert.equal(relativeGrade({ mean: 80, sd: 5, total: 49 }).grade, 'F')

  assert.equal(relativeGrade({ mean: 70, sd: 9, total: 74 }).grade, 'B')
  assert.equal(relativeGrade({ mean: 70, sd: 9, total: 75 }).grade, 'A')
})

test('relativeGrade partitions 0..100 cleanly across edge cases', () => {
  const cases = [
    [0, 0],
    [20, 5],
    [25, 20],
    [68.4, 11.7],
    [72, 12],
    [80, 0],
    [88, 12],
    [95, 0],
    [100, 0],
  ] as const

  for (const [mean, sd] of cases) {
    const { bands } = relativeGrade({ mean, sd, total: 50 })
    const covered = new Set<number>()
    for (const band of bands) {
      if (band.min === null || band.max === null) continue
      assert.ok(band.min <= band.max)
      for (let mark = band.min; mark <= band.max; mark++) {
        assert.equal(covered.has(mark), false)
        covered.add(mark)
      }
    }
    assert.equal(covered.size, 101)
  }
})
