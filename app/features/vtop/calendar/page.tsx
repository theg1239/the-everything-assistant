import type { Metadata } from 'next'
import { FeaturePage } from '@/components/public/feature-page'
import { Semester } from '@/components/public/semester'

export const dynamic = 'force-dynamic'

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

export default async function CalendarPage() {
  return (
    <FeaturePage
      title="academic calendar"
      note="every exam and day off left this semester."
      questions={['help me plan for cat 1', 'when does the semester end']}
    >
      <Semester now={new Date()} />
    </FeaturePage>
  )
}
