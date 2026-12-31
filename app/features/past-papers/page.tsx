import { COURSE_MAP } from '@/lib/course-map'
import { linkPreview } from '@/lib/link-preview'
import { coursesWithPapers } from '@/lib/papers/course-page'
import { PublicShell } from '@/components/public-shell'
import { Breadcrumbs } from '@/components/public/structured-data'
import { AllCourses } from './all-courses'
import { PastPapersClient } from './papers-client'

const popular = [
  'BCSE202L',
  'BCSE302L',
  'BCSE303L',
  'BCSE308L',
  'BCSE306L',
  'BCSE209L',
  'BMAT101L',
  'BPHY101L',
].map((code): [string, string] => [code, COURSE_MAP[code]!])

const everyCourse = coursesWithPapers
  .map(({ code, name }): [string, string] => [code, name.toLowerCase()])
  .sort(([, a], [, b]) => a.localeCompare(b))

export const metadata = linkPreview('papers', {
  title: 'VIT previous year question papers',
  description: `CAT 1, CAT 2 and FAT question papers for ${coursesWithPapers.length} courses at VIT Vellore. search by course code or name and open them free.`,
  path: '/features/past-papers',
})

export default function PastPapersPage() {
  return (
    <PublicShell>
      <Breadcrumbs
        pages={[
          ['features', '/features'],
          ['past papers', '/features/past-papers'],
        ]}
      />
      <PastPapersClient popular={popular}>
        <h2 className="mb-2 mt-14 text-xl">all courses with papers</h2>
        <AllCourses courses={everyCourse} />
      </PastPapersClient>
    </PublicShell>
  )
}
