import { linkPreview } from '@/lib/link-preview'
import { FeaturePage } from '@/components/public/feature-page'
import { Semester } from '@/components/public/semester'

export const dynamic = 'force-dynamic'

export const metadata = linkPreview('calendar', {
  title: 'calendar',
  description: 'exam dates, holidays and the semester schedule.',
  path: '/features/vtop/calendar',
})

export default async function CalendarPage() {
  return (
    <FeaturePage
      path="/features/vtop/calendar"
      title="academic calendar"
      note="every exam and day off left this semester."
      questions={['help me plan for cat 1', 'when does the semester end']}
    >
      <Semester now={new Date()} />
    </FeaturePage>
  )
}
