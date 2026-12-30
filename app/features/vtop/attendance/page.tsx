import type { Metadata } from 'next'
import { FeaturePage } from '@/components/public/feature-page'
import { AttendancePlanner } from '@/components/public/attendance-planner'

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
    <FeaturePage
      title="attendance"
      note="see how many classes you can miss and stay on 75%. link vtop and it knows your numbers."
      questions={['how many classes can i miss', 'which courses are below 75%']}
    >
      <AttendancePlanner />
    </FeaturePage>
  )
}
