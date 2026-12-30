import type { Metadata } from 'next'
import { FeaturePageTemplate } from '@/components/feature-page-template'

export const metadata: Metadata = {
  title: 'timetable',
  description: 'Check daily classes, slot timings, rooms, and faculty from VTOP.',
  openGraph: {
    title: 'timetable | the everything assistant',
    description: 'Check daily classes, slot timings, rooms, and faculty from VTOP.',
    url: 'https://www.everything-assistant.com/features/vtop/timetable',
  },
  alternates: {
    canonical: 'https://www.everything-assistant.com/features/vtop/timetable',
  },
}

export default function TimetablePage() {
  return (
    <FeaturePageTemplate
      title="timetable"
      queries={[
        'show my timetable',
        'what classes do i have today',
        'next class',
        'classes on monday',
        'where is my next class',
      ]}
      breadcrumb={[
        { label: 'features', href: '/features' },
        { label: 'vtop', href: '/features/vtop' },
      ]}
    />
  )
}
