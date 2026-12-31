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
  nearbyCourses,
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
const counted = (count: number) => `${count} previous year ${count === 1 ? 'paper' : 'papers'}`

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const course = await load(params)
  if (!course) return { title: 'course not found', robots: { index: false } }
  const { code, name, papers, partial } = course
  const { exams, years } = describePapers(papers)
  const kinds = list.format(exams.map(({ exam }) => exam)) || 'exam'
  return {
    ...linkPreview('papers', {
      title: `${code} ${name.toLowerCase()} question papers`,
      description: papers.length
        ? `${counted(papers.length)} for ${name.toLowerCase()} (${code}) at VIT${years && `, ${years}`}. ${kinds} question papers, free to open.`
        : `CAT and FAT question papers for ${name.toLowerCase()} (${code}) at VIT Vellore.`,
      path: coursePath(fullCode(code)),
    }),
    ...(!papers.length && !partial && { robots: { index: false, follow: true } }),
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
  const { exams, years } = describePapers(papers)
  const nearby = nearbyCourses(code)

  return (
    <PublicShell
      at="library"
      title={name.toLowerCase()}
      above={
        <Link
          href="/features/past-papers"
          className="-ml-2.5 mb-2 inline-flex min-h-11 items-center rounded-xl px-2.5 text-[.9375rem] text-muted-foreground transition-colors duration-150 hover:text-foreground"
        >
          all courses
        </Link>
      }
      note={
        papers.length
          ? `${counted(papers.length)} for ${code} at VIT${years && `, ${years}`}${exams.length ? `: ${list.format(exams.map(({ exam, count }) => `${count} ${exam}`))}` : ''}.`
          : partial
            ? `the ${code} papers could not be loaded. try again in a minute.`
            : `no ${code} papers yet.`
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
          </section>
        )}
      </div>
    </PublicShell>
  )
}
