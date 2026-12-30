import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { linkPreview } from '@/lib/link-preview'
import { PublicShell } from '@/components/public-shell'
import { SUBJECTS } from '../../subjects'
import { CoursePapersClient } from '../../course-papers-client'

interface SubjectPageProps {
  params: Promise<{ subject: string }>
}

export async function generateMetadata({ params }: SubjectPageProps): Promise<Metadata> {
  const { subject } = await params
  const data = SUBJECTS[subject]

  if (!data) {
    return { title: 'subject not found' }
  }

  const title = `${data.name} past papers`
  const description = `FAT, CAT, and quiz past papers for ${data.fullName}.`

  return linkPreview('papers', {
    title,
    description,
    path: `/features/past-papers/subject/${subject}`,
  })
}

export async function generateStaticParams() {
  return Object.keys(SUBJECTS).map(subject => ({ subject }))
}

export default async function SubjectPapersPage({ params }: SubjectPageProps) {
  const { subject } = await params
  const data = SUBJECTS[subject]

  if (!data) {
    notFound()
  }

  return (
    <PublicShell>
      <CoursePapersClient
        courseCode={data.code}
        courseName={data.fullName}
        askPrompt={`find ${data.name.toLowerCase()} past papers`}
        queryParam="course"
      />
    </PublicShell>
  )
}
