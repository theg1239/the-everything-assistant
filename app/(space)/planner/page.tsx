import { preload } from 'react-dom'
import { Planner } from '@/components/planner/planner'
import { linkPreview } from '@/lib/link-preview'
import { listedSemester } from '@/lib/planner/offered'

export const metadata = linkPreview('planner', {
  title: 'FFCS timetable planner for VIT Vellore',
  description: `pick your courses, faculty and free hours for ${listedSemester} at VIT Vellore and see every timetable without a clash.`,
  path: '/planner',
})

export default function PlannerPage() {
  preload('/ffcs/scope-25.json', { as: 'fetch', crossOrigin: 'anonymous' })
  return <Planner />
}
