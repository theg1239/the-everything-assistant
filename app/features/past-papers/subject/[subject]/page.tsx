import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PublicShell } from '@/components/public-shell'
import { CoursePapersClient } from '../../course-papers-client'

const SUBJECTS: Record<string, { name: string; fullName: string; code: string }> = {
  mathematics: { name: 'Mathematics', fullName: 'Engineering Mathematics', code: 'BMAT101L' },
  physics: { name: 'Physics', fullName: 'Engineering Physics', code: 'BPHY101L' },
  chemistry: { name: 'Chemistry', fullName: 'Engineering Chemistry', code: 'BCHY101L' },
  calculus: { name: 'Calculus', fullName: 'Calculus for Engineers', code: 'BMAT101L' },
  'linear-algebra': { name: 'Linear Algebra', fullName: 'Linear Algebra and Matrix Theory', code: 'BMAT201L' },
  'probability-statistics': { name: 'Probability & Statistics', fullName: 'Probability and Statistics', code: 'BMAT202L' },
  'discrete-mathematics': { name: 'Discrete Mathematics', fullName: 'Discrete Mathematics and Graph Theory', code: 'BMAT205L' },
  'computer-science': { name: 'Computer Science', fullName: 'Computer Science & Engineering', code: 'BCSE102L' },
  'data-structures': { name: 'Data Structures', fullName: 'Data Structures and Algorithms', code: 'BCSE202L' },
  'database-systems': { name: 'DBMS', fullName: 'Database Management Systems', code: 'BCSE302L' },
  'operating-systems': { name: 'Operating Systems', fullName: 'Operating Systems', code: 'BCSE303L' },
  'computer-networks': { name: 'Computer Networks', fullName: 'Computer Networks', code: 'BCSE308L' },
  'computer-architecture': { name: 'Computer Architecture', fullName: 'Computer Architecture and Organization', code: 'BCSE205L' },
  'theory-of-computation': { name: 'Theory of Computation', fullName: 'Theory of Computation', code: 'BCSE304L' },
  'compiler-design': { name: 'Compiler Design', fullName: 'Compiler Design', code: 'BCSE307L' },
  'software-engineering': { name: 'Software Engineering', fullName: 'Software Engineering', code: 'BCSE301L' },
  'machine-learning': { name: 'Machine Learning', fullName: 'Machine Learning', code: 'BCSE209L' },
  'artificial-intelligence': { name: 'AI', fullName: 'Artificial Intelligence', code: 'BCSE306L' },
  'deep-learning': { name: 'Deep Learning', fullName: 'Deep Learning', code: 'BCSE332L' },
  'data-mining': { name: 'Data Mining', fullName: 'Data Mining', code: 'BCSE208L' },
  'digital-electronics': { name: 'Digital Electronics', fullName: 'Digital Electronics and Logic Design', code: 'BECE102L' },
  microprocessors: { name: 'Microprocessors', fullName: 'Microprocessors and Microcontrollers', code: 'BECE204L' },
  'vlsi-design': { name: 'VLSI Design', fullName: 'VLSI System Design', code: 'BECE303L' },
  'signals-systems': { name: 'Signals & Systems', fullName: 'Signals and Systems', code: 'BECE301L' },
  'embedded-systems': { name: 'Embedded Systems', fullName: 'Embedded Systems Design', code: 'BCSE305L' },
  'web-technologies': { name: 'Web Technologies', fullName: 'Web Technologies', code: 'BITE304L' },
  'information-security': { name: 'Information Security', fullName: 'Information Security', code: 'BCSE317L' },
  cryptography: { name: 'Cryptography', fullName: 'Cryptography and Network Security', code: 'BCSE309L' },
  'cloud-computing': { name: 'Cloud Computing', fullName: 'Cloud Computing', code: 'BITE412L' },
  'internet-of-things': { name: 'IoT', fullName: 'Internet of Things', code: 'BCSE401L' },
  'big-data': { name: 'Big Data', fullName: 'Big Data Analytics', code: 'BCSE402L' },
}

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

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `https://www.everything-assistant.com/features/past-papers/subject/${subject}`,
    },
    alternates: {
      canonical: `https://www.everything-assistant.com/features/past-papers/subject/${subject}`,
    },
  }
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
