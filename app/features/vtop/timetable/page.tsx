import Link from 'next/link'
import { linkPreview } from '@/lib/link-preview'
import type { Answer } from '@/components/public/answers'
import { FeaturePage } from '@/components/public/feature-page'
import { SlotWeek, type SlotRow } from '@/components/public/slot-week'
import schema from '@/public/ffcs/schemas/vellore.json'

export const metadata = linkPreview('timetable', {
  title: 'VIT slot timings and timetable',
  description:
    'check VIT Vellore theory and lab slot timings from monday to friday, spot clashes and build a clash-free timetable for this semester.',
  path: '/features/vtop/timetable',
})

const taught = (rows: Partial<SlotRow>[]) =>
  rows.flatMap(({ start, end, days }) =>
    start && end && days && Object.keys(days).length ? [{ start, end, days }] : []
  )
const slots = { theory: taught(schema.theory), lab: taught(schema.lab) }

const answers: readonly Answer[] = [
  [
    'what are the VIT theory slot timings?',
    'theory classes run monday to friday for 50 minutes on the hour: morning classes start at 8, 9, 10, 11 am and 12 pm, lunch is 12:50 to 2:00 pm, afternoon classes start at 2, 3, 4, 5 and 6 pm, and a late slot runs from 7:01 to 7:50 pm.',
  ],
  [
    'what are the VIT lab slot timings?',
    'labs run two or more periods in a row across L1 to L30 in the morning (8:00 to 9:40 am, 9:51 to 11:30 am, 11:40 am to 1:20 pm) and L31 to L60 in the afternoon (2:00 to 3:40 pm, 3:51 to 5:30 pm, 5:40 to 7:20 pm).',
  ],
  [
    'how do morning and afternoon slots map to days?',
    'the first theory slots of each half follow the weekdays: monday opens with A1 at 8 am and A2 at 2 pm, tuesday with B1 and B2, wednesday with C1 and C2, thursday with D1 and D2, and friday with E1 and E2.',
  ],
  [
    'how do i build a VIT timetable without clashes?',
    <>
      use the <Link href="/planner">course planner</Link> to pick your courses and faculty from this
      semester’s sections and see every clash-free timetable that fits. a normal FFCS semester
      allows 16 to 27 credits, and once classes start you can track your{' '}
      <Link href="/features/vtop/attendance">attendance</Link> too.
    </>,
  ],
]

export default function TimetablePage() {
  return (
    <FeaturePage
      at="hostel"
      about="your classes"
      guides={['ffcs', 'attendance', 'exams']}
      path="/features/vtop/timetable"
      title="VIT slot timings and timetable"
      note="tap your slots to see the timings and spot a clash."
      questions={['what classes do i have today', 'where is my next class']}
      answers={answers}
    >
      <SlotWeek slots={slots} />
    </FeaturePage>
  )
}
