import type { Metadata } from 'next'
import { FeaturePageTemplate } from '@/components/feature-page-template'

export const metadata: Metadata = {
  title: 'attendance',
  description: 'Check course attendance, slot breakdown, and 75% projections from VTOP.',
  openGraph: {
    title: 'attendance | the everything assistant',
    description: 'Check course attendance, slot breakdown, and 75% projections from VTOP.',
    url: 'https://www.everything-assistant.com/features/vtop/attendance',
  },
  alternates: {
    canonical: 'https://www.everything-assistant.com/features/vtop/attendance',
  },
}

export default function AttendancePage() {
  return (
    <FeaturePageTemplate
      title="attendance"
      queries={[
        'show my attendance',
        'how many classes can i miss',
        'which courses are below 75%',
        'attendance for BCSE202L',
        'slot-wise attendance',
      ]}
      breadcrumb={[
        { label: 'features', href: '/features' },
        { label: 'vtop', href: '/features/vtop' },
      ]}
    />
  )
}
