import type { Metadata } from 'next'
import { PublicShell } from '@/components/public-shell'
import { PastPapersClient } from './papers-client'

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
      <PastPapersClient />
    </PublicShell>
  )
}
