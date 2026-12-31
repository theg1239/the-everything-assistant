import Link from 'next/link'
import { linkPreview } from '@/lib/link-preview'
import type { Answer } from '@/components/public/answers'
import { FeaturePage } from '@/components/public/feature-page'
import { RelativeGradingPlanner } from '@/components/public/relative-grading-planner'

export const metadata = linkPreview('grades', {
  title: 'VIT relative grading calculator',
  description:
    'check your grade and every grade mark range at VIT Vellore from class mean, standard deviation and your total out of 100.',
  path: '/features/vtop/relative-grading',
})

const answers: readonly Answer[] = [
  [
    'what is the VIT relative grading formula?',
    'for theory classes of more than 10 students, S needs mean + 1.5 sd and at least 90, A is mean + 0.5 sd up to S, B is mean - 0.5 sd up to A, C is mean - 1 sd up to B, D is mean - 1.5 sd up to C, and E goes down to mean - 2 sd. your total out of 100 is rounded up to the next whole number first, and the grade limits are rounded to the nearest one.',
  ],
  [
    'when does an S grade drop below 90 or use fixed marks?',
    'if nobody reaches mean + 1.5 sd and 90, the top 5% of the class or 3 students, whichever is more, get an S grade, and under version 5.0 they need 80 or more. labs, soft skills, projects and classes of 10 or fewer use fixed marks instead: S 90, A 80, B 70, C 60, D 55, E 50, and below 50 is F.',
  ],
  [
    'what marks do i need to pass a course?',
    'you need at least 40 out of 100 in the theory FAT, and at least 50% in the lab or project part if there is one. courses with a lab or project need at least 50 overall, while theory only courses use the relative pass mark, which is never above 50. there is no minimum for CATs or other internal marks.',
  ],
  [
    'can anyone predict my grade from marks alone?',
    <>
      no, because a class is one course, slot and teacher, and the cutoffs depend on that class’s
      mean and spread. once you have expected grades, work out your semester total in the{' '}
      <Link href="/features/vtop/grades">VIT CGPA calculator</Link>.
    </>,
  ],
]

export default function RelativeGradingPage() {
  return (
    <FeaturePage
      at="mb"
      about="your marks"
      guides={['grading', 'exams', 'backlogs']}
      path="/features/vtop/relative-grading"
      title="VIT relative grading"
      note="your grade from the class mean and spread"
      questions={[
        'show my marks',
        'how does relative grading work at VIT',
        'how many marks do i need to pass FAT',
      ]}
      answers={answers}
    >
      <RelativeGradingPlanner />
    </FeaturePage>
  )
}
