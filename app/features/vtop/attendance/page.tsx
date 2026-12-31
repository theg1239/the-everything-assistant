import Link from 'next/link'
import { linkPreview } from '@/lib/link-preview'
import type { Answer } from '@/components/public/answers'
import { FeaturePage } from '@/components/public/feature-page'
import { AttendancePlanner } from '@/components/public/attendance-planner'

export const metadata = linkPreview('attendance', {
  title: 'VIT attendance calculator',
  description:
    'check how many classes you can miss or need to attend to stay on 75% at VIT Vellore, plus the attendance rules for CAT and FAT.',
  path: '/features/vtop/attendance',
})

const answers: readonly Answer[] = [
  [
    'what is the VIT attendance requirement?',
    'you need 75% attendance in each course, counted from the day of registration. it is checked before CAT 1, before CAT 2 and on the last instructional day for FAT.',
  ],
  [
    'what happens if attendance is below 75%?',
    <>
      falling below 75% means you are debarred from that exam, and being debarred from FAT gives an
      N2 grade. check how N grades affect your <Link href="/features/vtop/grades">CGPA</Link>.
    </>,
  ],
  [
    'does a 9 CGPA exempt me from 75% attendance?',
    'a student with a CGPA of 9.00 or more and no current backlog is exempt from the 75% rule, except in summer or weekend semesters. the list is made again before each exam, and because 2026-27 circulars only repeat the 75% rule, confirm with your proctor before relying on it.',
  ],
  [
    'do od or medical leave add to attendance?',
    'no, the remaining 25% covers illness, medical leave, family, events, od, clubs and competitions, and a medical certificate or od does not add attendance on top. after a long illness, the way out is a break of study asked through the proctor.',
  ],
]

export default function AttendancePage() {
  return (
    <FeaturePage
      at="sjt"
      about="your attendance"
      guides={['attendance', 'backlogs', 'exams']}
      path="/features/vtop/attendance"
      title="VIT attendance calculator"
      note="how many classes you can miss, or need to attend, to stay on 75%."
      questions={['how many classes can i miss', 'which courses are below 75%']}
      answers={answers}
    >
      <AttendancePlanner />
    </FeaturePage>
  )
}
