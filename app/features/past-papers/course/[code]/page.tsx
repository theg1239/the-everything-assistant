import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { COURSE_MAP } from '@/lib/course-map'
import { PublicShell } from '@/components/public-shell'
import { CoursePapersClient } from '../../course-papers-client'

interface PageProps {
  params: Promise<{ code: string }>
}

export async function generateStaticParams() {
  return Object.keys(COURSE_MAP).map(code => ({
    code: code.toLowerCase(),
  }))
}

function findCourse(code: string): { code: string; name: string } | null {
  const upperCode = code.toUpperCase()
  if (COURSE_MAP[upperCode]) {
    return { code: upperCode, name: COURSE_MAP[upperCode] }
  }
  const found = Object.entries(COURSE_MAP).find(
    ([k]) => k.toLowerCase() === code.toLowerCase()
  )
  return found ? { code: found[0], name: found[1] } : null
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { code } = await params
  const course = findCourse(code)

  if (!course) {
    return {
      title: 'course not found',
      description: 'The requested course was not found.',
    }
  }

  const title = `${course.code} ${course.name} past papers`
  const description = `FAT, CAT, and quiz past papers for ${course.code} ${course.name}.`

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      url: `https://www.everything-assistant.com/features/past-papers/course/${code.toLowerCase()}`,
      siteName: 'the everything assistant',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
    alternates: {
      canonical: `https://www.everything-assistant.com/features/past-papers/course/${code.toLowerCase()}`,
    },
  }
}

export default async function CoursePage({ params }: PageProps) {
  const { code } = await params
  const course = findCourse(code)

  if (!course) {
    notFound()
  }

  return (
    <PublicShell>
      <CoursePapersClient
        courseCode={course.code}
        courseName={course.name}
        askPrompt={`find ${course.code} ${course.name} past papers`}
      />
    </PublicShell>
  )
}
