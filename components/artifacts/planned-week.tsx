import Link from 'next/link'
import { WeekGrid } from '@/components/planner/week-grid'
import '@/components/planner/planner.css'
import { busyBits, meetingsOf } from '@/lib/planner/slots'
import type { PlannedWeek as Plan } from './results'

/** The first timetable that fits. Tapping a class or the link opens all of them. */
export default function PlannedWeek({ plan }: { plan: Plan | null }) {
  const open = (label: string) => (
    <Link
      className="flex min-h-11 items-center font-medium text-primary"
      href={plan?.planner ?? '/planner'}
    >
      {label}
    </Link>
  )
  if (!plan) return <div className="px-4 py-1 text-sm">{open('open the course planner')}</div>
  const courses = plan.timetable.map(({ code, faculty, slot, room, lab }) => ({
    code,
    sections: [{ faculty, slot, room, lab }],
    meetings: [
      ...meetingsOf(slot).map(m => ({ ...m, lab: /^L\d/.test(m.slot) })),
      ...meetingsOf(lab?.slot ?? '').map(m => ({ ...m, lab: true })),
    ],
  }))
  return (
    <div className="p-4 pb-2 text-sm">
      {plan.problem && <p className="mb-2">{plan.problem}</p>}
      {courses.length > 0 && busyBits(courses.flatMap(c => c.meetings)) !== 0n && (
        <WeekGrid
          courses={courses}
          titles={new Map(plan.timetable.map(course => [course.code, course.title]))}
          preview={[]}
          tints={new Map(plan.timetable.map((course, i) => [course.code, i % 8]))}
          onPick={() => window.location.assign(plan.planner)}
        />
      )}
      {open(
        plan.fits > 1
          ? `see all ${plan.fits.toLocaleString('en-IN')}${plan.more ? '+' : ''} timetables`
          : 'change it in the planner'
      )}
    </div>
  )
}
