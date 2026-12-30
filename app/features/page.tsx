import type { Metadata } from 'next'
import FeaturesClient from './features-client'

export const metadata: Metadata = {
  title: 'features',
  description:
    'VTOP integration, past papers search, mess menu, attendance, grades, timetable, and academic calendar.',
  openGraph: {
    title: 'features | the everything assistant',
    description:
      'VTOP integration, past papers search, mess menu, attendance, grades, timetable, and academic calendar.',
    url: 'https://everything-assistant.com/features',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'the everything assistant',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'features | the everything assistant',
    description: 'VTOP integration, past papers search, mess menu, and campus tools.',
  },
  alternates: {
    canonical: 'https://everything-assistant.com/features',
  },
}

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  name: 'The Everything Assistant Features',
  description: 'Campus tools in The Everything Assistant',
  url: 'https://everything-assistant.com/features',
  numberOfItems: 7,
  itemListElement: [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'Past Papers',
      description: 'Search FAT, CAT, and quiz papers by course code or title',
      url: 'https://everything-assistant.com/features/past-papers',
    },
    {
      '@type': 'ListItem',
      position: 2,
      name: 'VTOP',
      description: 'Access attendance, marks, grades, and timetable from VTOP',
      url: 'https://everything-assistant.com/features/vtop',
    },
    {
      '@type': 'ListItem',
      position: 3,
      name: 'Mess Menu',
      description: 'View daily meals across hostels',
      url: 'https://everything-assistant.com/features/mess-menu',
    },
    {
      '@type': 'ListItem',
      position: 4,
      name: 'Attendance',
      description: 'Track course attendance and 75% projections',
      url: 'https://everything-assistant.com/features/vtop/attendance',
    },
    {
      '@type': 'ListItem',
      position: 5,
      name: 'Grades',
      description: 'View semester grades, marks, and CGPA history',
      url: 'https://everything-assistant.com/features/vtop/grades',
    },
    {
      '@type': 'ListItem',
      position: 6,
      name: 'Timetable',
      description: 'View classes, slot timings, and rooms',
      url: 'https://everything-assistant.com/features/vtop/timetable',
    },
    {
      '@type': 'ListItem',
      position: 7,
      name: 'Academic Calendar',
      description: 'View exam dates, holidays, and semester schedules',
      url: 'https://everything-assistant.com/features/vtop/calendar',
    },
  ],
}

export default function FeaturesPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <FeaturesClient />
    </>
  )
}
