import assert from 'node:assert/strict'
import test from 'node:test'
import sitemap from '../app/sitemap'
import nextConfig from '../next.config'
import { COURSE_MAP } from '../lib/course-map'
import { coursesWithPapers, describePapers, nearbyCourses } from '../lib/papers/course-page'

test('the sitemap lists each page once and only courses with papers', () => {
  const urls = sitemap().map(({ url }) => url)
  assert.equal(new Set(urls).size, urls.length)
  const courses = urls.filter(url => url.includes('/past-papers/course/'))
  assert.equal(courses.length, coursesWithPapers.length)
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
    { ...paper, examType: 'FAT', year: '2022' },
    { ...paper, examType: 'CAT-2' },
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
  })
  assert.deepEqual(describePapers([]), { count: 0, exams: [], years: '' })
})

test('more courses come from the same department and never repeat the page itself', () => {
  const nearby = nearbyCourses('BCSE302L')
  assert.equal(nearby.length, 8)
  assert.ok(nearby.every(({ code }) => code.startsWith('BCSE') && code !== 'BCSE302L'))
})
