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
    'does VTOP round attendance up?',
    'yes. VTOP rounds up to the next whole percent, so anything above 74% shows as 75%. 20 of 27 classes is 74.07% and shows as 75%, while 37 of 50 is exactly 74% and is short. this calculator counts the same way.',
  ],
  [
    'what happens if attendance is below 75%?',
    <>
      falling below 75% on VTOP means you are debarred from that exam, and being debarred from FAT
      gives an N2 grade. check how N grades affect your{' '}
      <Link href="/features/vtop/grades">CGPA</Link>.
    </>,
  ],
  [
    'does a 9 CGPA exempt me from 75% attendance?',
    'a student with a CGPA of 9.00 or more and no current backlog is exempt from the 75% rule, except in summer or weekend semesters. the list is made again before each exam, and because 2026-27 circulars only repeat the 75% rule, confirm with your proctor before relying on it.',
  ],
  [
    'do OD and medical leave count as attendance?',
    'yes. when your OD or medical leave is processed, you get attendance for the classes you missed. until then they show as absent, so your percentage can go up later.',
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
      note="how many classes you can still miss"
      questions={['how many classes can i miss', 'which courses are below 75%']}
      answers={answers}
    >
      <AttendancePlanner />
    </FeaturePage>
  )
}
