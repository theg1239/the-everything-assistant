import type { Metadata } from 'next'
import { FeaturePageTemplate } from '@/components/feature-page-template'

export const metadata: Metadata = {
  title: 'academic calendar',
  description: 'Check exam dates, holidays, and semester schedules.',
  openGraph: {
    title: 'academic calendar | the everything assistant',
    description: 'Check exam dates, holidays, and semester schedules.',
    url: 'https://www.everything-assistant.com/features/vtop/calendar',
  },
  alternates: {
    canonical: 'https://www.everything-assistant.com/features/vtop/calendar',
  },
}

export default function CalendarPage() {
  return (
    <FeaturePageTemplate
      title="academic calendar"
      queries={[
        'when is cat 1',
        'show fat dates',
        'upcoming holidays',
        'when does the semester end',
        'exam schedule',
      ]}
      breadcrumb={[
        { label: 'features', href: '/features' },
        { label: 'vtop', href: '/features/vtop' },
      ]}
    />
  )
}
