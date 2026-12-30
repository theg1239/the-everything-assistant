import type { Metadata } from 'next'
import { PublicShell, publicTitle } from '@/components/public-shell'
import { Tiles } from '@/components/public/tiles'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'features',
  description:
    'VTOP integration, past papers search, mess menu, attendance, grades, timetable, and academic calendar.',
  openGraph: {
    title: 'features | the everything assistant',
    description:
      'VTOP integration, past papers search, mess menu, attendance, grades, timetable, and academic calendar.',
    url: 'https://www.everything-assistant.com/features',
    images: [{ url: '/og-image.jpg', width: 1200, height: 630, alt: 'the everything assistant' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'features | the everything assistant',
    description: 'VTOP integration, past papers search, mess menu, and campus tools.',
  },
  alternates: {
    canonical: 'https://www.everything-assistant.com/features',
  },
}

const FEATURES = [
  {
    title: 'past papers',
    description: 'search FAT, CAT, and quiz papers by course code or title',
    href: '/features/past-papers',
  },
  {
    title: 'vtop',
    description: 'attendance, marks, grades, timetable, and calendar',
    href: '/features/vtop',
  },
  {
    title: 'attendance',
    description: 'course attendance and 75% projections',
    href: '/features/vtop/attendance',
  },
  {
    title: 'grades',
    description: 'semester grades, marks, and CGPA',
    href: '/features/vtop/grades',
  },
  {
    title: 'timetable',
    description: 'class schedule, slots, and rooms',
    href: '/features/vtop/timetable',
  },
  {
    title: 'calendar',
    description: 'exam dates, holidays, and semester schedule',
    href: '/features/vtop/calendar',
  },
  {
    title: 'mess menu',
    description: 'daily meals by hostel and mess type',
    href: '/features/mess-menu',
  },
] as const

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  name: 'The Everything Assistant Features',
  description: 'Campus tools in The Everything Assistant',
  url: 'https://www.everything-assistant.com/features',
  numberOfItems: FEATURES.length,
  itemListElement: FEATURES.map((feature, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: feature.title,
    description: feature.description,
    url: `https://www.everything-assistant.com${feature.href}`,
  })),
}

export default async function FeaturesPage() {
  return (
    <PublicShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <h1 className={publicTitle + ' mb-10 max-w-[18ch] lg:mb-14'}>
        everything about campus, in one place
      </h1>
      <Tiles now={new Date()} />
    </PublicShell>
  )
}
