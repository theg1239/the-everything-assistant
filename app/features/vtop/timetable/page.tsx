import type { Metadata } from 'next'
import { FeaturePage } from '@/components/public/feature-page'
import { SlotWeek, type SlotRow } from '@/components/public/slot-week'
import schema from '@/public/ffcs/schemas/vellore.json'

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

const taught = (rows: Partial<SlotRow>[]) =>
  rows.flatMap(({ start, days }) =>
    start && days && Object.keys(days).length ? [{ start, days }] : []
  )
const slots = { theory: taught(schema.theory), lab: taught(schema.lab) }

export default function TimetablePage() {
  return (
    <FeaturePage
      title="timetable"
      note="tap your slots to see your week. link vtop and ask where to be."
      questions={['what classes do i have today', 'where is my next class']}
    >
      <SlotWeek slots={slots} />
    </FeaturePage>
  )
}
