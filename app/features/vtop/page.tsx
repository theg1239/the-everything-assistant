import type { Metadata } from 'next'
import { FeaturePageTemplate } from '@/components/feature-page-template'

export const metadata: Metadata = {
  title: 'VTOP',
  description: 'Check VTOP attendance, marks, grades, timetable, and exam dates through chat.',
  openGraph: {
    title: 'VTOP | the everything assistant',
    description: 'Check VTOP attendance, marks, grades, timetable, and exam dates through chat.',
    url: 'https://www.everything-assistant.com/features/vtop',
  },
  alternates: {
    canonical: 'https://www.everything-assistant.com/features/vtop',
  },
}

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'VTOP',
  applicationCategory: 'EducationalApplication',
  operatingSystem: 'Web',
  description: 'Check VTOP attendance, marks, grades, timetable, and exam dates through chat.',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
  featureList: ['Attendance', 'Marks', 'Grades', 'Timetable', 'Academic calendar'],
}

export default function VTOPPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <FeaturePageTemplate
        title="vtop"
        note="Your VTOP password is encrypted on our server, never stored in plaintext, and you can unlink any time in settings."
        queries={[
          'show my attendance',
          'what is my cgpa',
          'show my timetable',
          'check my marks',
          'any upcoming exams',
          'show assignment deadlines',
        ]}
        breadcrumb={[{ label: 'features', href: '/features' }]}
      />
    </>
  )
}
