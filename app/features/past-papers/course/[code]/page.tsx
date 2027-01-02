import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import { COURSE_MAP } from '@/lib/course-map'
import { linkPreview } from '@/lib/link-preview'
import {
  coursePapers,
  coursePath,
  describePapers,
  fullCode,
  isListed,
  nearbyCourses,
  otherCodes,
} from '@/lib/papers/course-page'
import { PublicShell } from '@/components/public-shell'
import { Ask } from '@/components/public/ask'
import { Breadcrumbs } from '@/components/public/structured-data'
import { CoursePapers } from '../../course-papers'
import { courseCell, CourseName } from '../../course-name'
import { normalizePaper } from '../../paper-search-response'

interface PageProps {
  params: Promise<{ code: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

async function load(params: PageProps['params']) {
  const code = (await params).code.toUpperCase()
  const name = Object.hasOwn(COURSE_MAP, code) ? COURSE_MAP[code] : undefined
  if (!name) return null
  const found = await coursePapers(code)
  return { code, name, papers: found?.papers ?? [], partial: found?.partial ?? true }
}

const list = new Intl.ListFormat('en-IN')
const day = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})
const pill =
  'inline-flex min-h-11 items-center rounded-2xl bg-foreground/[.06] px-4 transition-colors duration-150 hover:bg-foreground/[.1]'
const counted = (count: number) => `${count} ${count === 1 ? 'paper' : 'papers'}`

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const course = await load(params)
  if (!course) return { title: 'course not found', robots: { index: false } }
  const { code, name, papers, partial } = course
  const { count, exams, years } = describePapers(papers)
  const kinds = list.format(exams.map(({ exam }) => exam)) || 'exam'
  return {
    ...linkPreview('papers', {
      title: `${code} ${name.toLowerCase()} question papers`,
      description: papers.length
        ? `${counted(count)} from previous years for ${name.toLowerCase()} (${code}) at VIT${years && `, ${years}`}. ${kinds} question papers, free to open.`
        : `CAT and FAT question papers for ${name.toLowerCase()} (${code}) at VIT Vellore.`,
      path: coursePath(fullCode(code)),
    }),
    ...(!isListed(code, count, partial) && { robots: { index: false, follow: true } }),
  }
}

export default async function CoursePage({ params, searchParams }: PageProps) {
  const course = await load(params)
  if (!course) notFound()
  const { code, name, papers, partial } = course
  const path = coursePath(fullCode(code))
  if (path !== coursePath(code) || (await params).code !== code.toLowerCase())
    permanentRedirect(path)
  const { exam, year } = await searchParams
  const { count, years, added } = describePapers(papers)
  const nearby = nearbyCourses(code)
  const sameName = otherCodes(code)

  return (
    <PublicShell
      at="library"
      title={name.toLowerCase()}
      note={
        papers.length ? (
          <>
            {counted(count)} for {code}
            {years && `, ${years}`}
            {added && (
              <span className="block">
                {count === 1 ? 'added' : 'last added'} {day.format(new Date(added)).toLowerCase()}
              </span>
            )}
          </>
        ) : partial ? (
          `the ${code} papers did not load. try again in a minute`
        ) : (
          `no ${code} papers yet`
        )
      }
    >
      <Breadcrumbs
        pages={[
          ['past papers', '/features/past-papers'],
          [`${code} ${name}`, path],
        ]}
      />
      <div className="grid items-start gap-x-16 gap-y-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="grid min-w-0 gap-6 lg:gap-8">
          {papers.length > 0 && (
            <CoursePapers
              courseCode={code}
              papers={papers.flatMap(paper => normalizePaper({ ...paper }) ?? [])}
              partial={partial}
              exam={typeof exam === 'string' ? exam : null}
              year={typeof year === 'string' ? year : null}
            />
          )}
          <Ask
            about={name.toLowerCase()}
            questions={[`help me revise ${name.toLowerCase()} from past papers`]}
          />
        </div>
        <div className="grid gap-14">
          {sameName.length > 0 && (
            <section aria-labelledby="same-name">
              <h2 id="same-name" className="mb-5 text-[1.75rem] font-light tracking-[-0.035em]">
                same name, other codes
              </h2>
              <ul className="flex flex-wrap gap-2">
                {sameName.map(other => (
                  <li key={other.code}>
                    <Link href={coursePath(other.code)} prefetch={false} className={pill}>
                      {other.code}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {nearby.length > 0 && (
            <section aria-labelledby="more-courses">
              <h2 id="more-courses" className="mb-5 text-[1.75rem] font-light tracking-[-0.035em]">
                more courses
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {nearby.map(other => (
                  <li key={other.code}>
                    <Link href={coursePath(other.code)} prefetch={false} className={courseCell}>
                      <CourseName code={other.code} name={other.name} />
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href="/features/past-papers" className={'mt-4 ' + pill}>
                all courses
              </Link>
            </section>
          )}
        </div>
      </div>
    </PublicShell>
  )
}
