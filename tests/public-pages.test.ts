import assert from 'node:assert/strict'
import test from 'node:test'
import sitemap from '../app/sitemap'
import nextConfig from '../next.config'
import { COURSE_MAP } from '../lib/course-map'
import {
  coursesWithPapers,
  describePapers,
  isListed,
  listedCourses,
  nearbyCourses,
  otherCodes,
} from '../lib/papers/course-page'

test('the sitemap lists each page once and only courses with three papers or more', () => {
  const entries = sitemap()
  const urls = entries.map(({ url }) => url)
  assert.equal(new Set(urls).size, urls.length)
  const courses = urls.filter(url => url.includes('/past-papers/course/'))
  assert.equal(courses.length, listedCourses.length)
  assert.ok(listedCourses.every(({ count }) => count >= 3))
  assert.ok(courses.length < coursesWithPapers.length)
  const today = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  for (const { lastModified } of entries)
    if (lastModified) assert.ok(String(lastModified) <= today, String(lastModified))
  assert.ok(courses.length > 50 && courses.length < Object.keys(COURSE_MAP).length)
})

test('old subject pages lead to a course that has papers', async () => {
  const moved = (await nextConfig.redirects!()) as { source: string; destination: string }[]
  const subjects = moved.filter(({ source }) => source.includes('/past-papers/subject/'))
  assert.equal(subjects.length, 31)
  for (const { destination } of subjects)
    assert.ok(COURSE_MAP[destination.split('/').at(-1)!.toUpperCase()], destination)
})

test('a course page counts its papers by exam and names the years they were held', () => {
  const paper = { title: 'Database Systems', metadata: '', year: '2024' }
  const described = describePapers([
    { ...paper, examType: 'FAT', year: '2022', added: '2026-11-30' },
    { ...paper, examType: 'CAT-2', added: '2025-08-12' },
    { ...paper, examType: 'Cat 1' },
    { ...paper, examType: 'CAT-1' },
    { ...paper, examType: '' },
    { ...paper, examType: 'Model papers' },
  ])
  assert.deepEqual(described, {
    count: 5,
    exams: [
      { exam: 'CAT 1', count: 2 },
      { exam: 'CAT 2', count: 1 },
      { exam: 'FAT', count: 1 },
      { exam: 'model', count: 1 },
    ],
    years: '2022 to 2024',
    added: '2026-11-30',
  })
  assert.deepEqual(describePapers([]), { count: 0, exams: [], years: '', added: undefined })
})

test('a page with one or two papers stays out of search until a third arrives', () => {
  assert.equal(isListed('BCSE302L', 2, false), false)
  assert.equal(isListed('BCSE302L', 3, false), true)
  assert.equal(isListed('BCSE302L', 0, true), true)
  assert.equal(isListed('NOPE101L', 2, true), false)
})

test('a course page links every other code with the same name, and only those', () => {
  const codes = otherCodes('BCSE202L')
  const name = COURSE_MAP.BCSE202L!.toLowerCase()
  const expected = coursesWithPapers.filter(
    c => c.code !== 'BCSE202L' && c.name.toLowerCase() === name
  )
  assert.ok(codes.length > 3)
  assert.deepEqual(new Set(codes), new Set(expected))
  assert.ok(nearbyCourses('BCSE202L', 50).every(c => c.name.toLowerCase() !== name))
})

test('more courses come from the same department and never repeat the page itself', () => {
  const nearby = nearbyCourses('BCSE302L')
  assert.equal(nearby.length, 8)
  assert.ok(nearby.every(({ code }) => code.startsWith('BCSE') && code !== 'BCSE302L'))
})
