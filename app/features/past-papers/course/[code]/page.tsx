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
import { PublicShell, publicTitle } from '@/components/public-shell'
import { Ask } from '@/components/public/ask'
import { Breadcrumbs } from '@/components/public/structured-data'
import { CoursePapers } from '../../course-papers'
import { courseCell, courseGrid, CourseName } from '../../course-name'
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
        ? `${counted(papers.length)} for ${name.toLowerCase()} (${code}) at VIT Vellore${years && `, ${years}`}. ${kinds} question papers, free to open.`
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
    <PublicShell>
      <Breadcrumbs
        pages={[
          ['past papers', '/features/past-papers'],
          [`${code} ${name}`, path],
        ]}
      />
      <h1 className={publicTitle + ' max-w-[20ch]'}>{name.toLowerCase()}</h1>
      <p className="mt-5 max-w-[38rem] text-pretty text-[1.0625rem] leading-relaxed text-muted-foreground">
        {papers.length
          ? `${counted(papers.length)} for ${code} at VIT Vellore${years && `, ${years}`}${exams.length ? `: ${list.format(exams.map(({ exam, count }) => `${count} ${exam}`))}` : ''}.`
          : partial
            ? `the ${code} papers could not be loaded. try again in a minute.`
            : `no ${code} papers yet.`}
      </p>
      <div className="mb-9 mt-6">
        <Ask questions={[`help me revise ${name.toLowerCase()} from past papers`]} />
      </div>
      {papers.length > 0 && (
        <CoursePapers
          courseCode={code}
          papers={papers.flatMap(paper => normalizePaper({ ...paper }) ?? [])}
          partial={partial}
          exam={typeof exam === 'string' ? exam : null}
          year={typeof year === 'string' ? year : null}
        />
      )}
      {nearby.length > 0 && (
        <section aria-labelledby="more-courses" className="mt-16">
          <h2 id="more-courses" className="mb-5 text-xl">
            more courses
          </h2>
          <ul className={courseGrid}>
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
    </PublicShell>
  )
}
