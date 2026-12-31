import Link from 'next/link'
import { COURSE_MAP } from '@/lib/course-map'
import { linkPreview } from '@/lib/link-preview'
import { coursePath, coursesWithPapers } from '@/lib/papers/course-page'
import { PublicShell } from '@/components/public-shell'
import { Breadcrumbs } from '@/components/public/structured-data'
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
        <ul className="-mx-2.5 gap-x-6 sm:columns-2 lg:columns-3">
          {coursesWithPapers
            .toSorted((a, b) => a.name.localeCompare(b.name))
            .map(({ code, name }) => (
              <li key={code} className="break-inside-avoid">
                <Link
                  href={coursePath(code)}
                  prefetch={false}
                  className="flex min-h-11 items-baseline justify-between gap-4 rounded-xl px-2.5 py-2.5 leading-snug text-muted-foreground transition-colors duration-150 hover:text-foreground"
                >
                  <span>{name.toLowerCase()}</span>
                  <span className="shrink-0 text-sm tabular-nums">{code}</span>
                </Link>
              </li>
            ))}
        </ul>
      </PastPapersClient>
    </PublicShell>
  )
}
