import { linkPreview } from '@/lib/link-preview'
import { FeaturePage } from '@/components/public/feature-page'
import { SlotWeek, type SlotRow } from '@/components/public/slot-week'
import schema from '@/public/ffcs/schemas/vellore.json'

export const metadata = linkPreview('timetable', {
  title: 'timetable',
  description: 'your classes, slot timings, rooms and faculty.',
  path: '/features/vtop/timetable',
})

const taught = (rows: Partial<SlotRow>[]) =>
  rows.flatMap(({ start, end, days }) =>
    start && end && days && Object.keys(days).length ? [{ start, end, days }] : []
  )
const slots = { theory: taught(schema.theory), lab: taught(schema.lab) }

export default function TimetablePage() {
  return (
    <FeaturePage
      path="/features/vtop/timetable"
      title="timetable"
      note="tap your slots to see your week. link vtop and ask where to be."
      questions={['what classes do i have today', 'where is my next class']}
    >
      <SlotWeek slots={slots} />
    </FeaturePage>
  )
}
