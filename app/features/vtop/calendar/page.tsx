import type { Metadata } from 'next'
import { calendarAnswers, calendarTerm } from '@/components/public/calendar-answers'
import { FeaturePage } from '@/components/public/feature-page'
import { Semester } from '@/components/public/semester'
import { linkPreview } from '@/lib/link-preview'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { name, year } = calendarTerm(new Date())
  return linkPreview('calendar', {
    title: `VIT Vellore academic calendar ${year}`,
    description: `CAT 1, CAT 2 and FAT dates, holidays, course withdrawal and the last class day at VIT Vellore for ${name}, with how many days are left.`,
    path: '/features/vtop/calendar',
  })
}

export default async function CalendarPage() {
  const now = new Date()
  const { name, year } = calendarTerm(now)
  return (
    <FeaturePage
      at="gandhi"
      about="the semester"
      guides={['exams', 'riviera', 'ffcs']}
      path="/features/vtop/calendar"
      title={`academic calendar ${year}`}
      note={`every exam, holiday and deadline left at VIT Vellore in ${name}.`}
      questions={['help me plan for CAT 1', 'when does the semester end']}
      answers={calendarAnswers(now)}
    >
      <Semester now={now} />
    </FeaturePage>
  )
}
