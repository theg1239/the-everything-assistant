import type { Metadata } from 'next'
import { PublicShell } from '@/components/public-shell'
import { COURSE_MAP } from '@/lib/course-map'
import { PastPapersClient } from './papers-client'
import { SUBJECTS } from './subjects'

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
const subjects = Object.entries(SUBJECTS).map(([slug, { name }]): [string, string] => [slug, name])

export const metadata: Metadata = {
  title: 'past papers',
  description: 'Search FAT, CAT 1, CAT 2, and quiz past papers by course code or title.',
  openGraph: {
    title: 'past papers | the everything assistant',
    description: 'Search FAT, CAT 1, CAT 2, and quiz past papers by course code or title.',
    url: 'https://www.everything-assistant.com/features/past-papers',
  },
  alternates: {
    canonical: 'https://www.everything-assistant.com/features/past-papers',
  },
}

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Past Papers Search',
  applicationCategory: 'EducationalApplication',
  operatingSystem: 'Web',
  description: 'Search FAT, CAT 1, CAT 2, and quiz past papers by course code or title.',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
}

export default function PastPapersPage() {
  return (
    <PublicShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <PastPapersClient popular={popular} subjects={subjects} />
    </PublicShell>
  )
}
