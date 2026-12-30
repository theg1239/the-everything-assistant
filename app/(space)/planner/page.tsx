import { Planner } from '@/components/planner/planner'
import { linkPreview } from '@/lib/link-preview'

export const metadata = linkPreview('planner', {
  title: 'course planner',
  description: 'pick your courses and faculty. see every timetable that fits.',
  path: '/planner',
})

export default function PlannerPage() {
  return <Planner />
}
