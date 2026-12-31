import { linkPreview } from '@/lib/link-preview'
import { FeaturePage } from '@/components/public/feature-page'
import { AttendancePlanner } from '@/components/public/attendance-planner'

export const metadata = linkPreview('attendance', {
  title: 'attendance',
  description: 'see how many classes you can miss and stay on 75%.',
  path: '/features/vtop/attendance',
})

export default function AttendancePage() {
  return (
    <FeaturePage
      path="/features/vtop/attendance"
      title="attendance"
      note="see how many classes you can miss and stay on 75%. link vtop and it knows your numbers."
      questions={['how many classes can i miss', 'which courses are below 75%']}
    >
      <AttendancePlanner />
    </FeaturePage>
  )
}
