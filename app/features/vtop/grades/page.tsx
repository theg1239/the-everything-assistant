import Link from 'next/link'
import { linkPreview } from '@/lib/link-preview'
import type { Answer } from '@/components/public/answers'
import { FeaturePage } from '@/components/public/feature-page'
import { GpaPlanner } from '@/components/public/gpa-planner'

export const metadata = linkPreview('grades', {
  title: 'VIT CGPA calculator',
  description:
    'calculate your semester GPA, cumulative CGPA and percentage for VIT Vellore, rounded up to two decimals with VIT grade points.',
  path: '/features/vtop/grades',
})

const answers: readonly Answer[] = [
  [
    'what are the VIT grade points?',
    'S is 10, A is 9, B is 8, C is 7, D is 6 and E is 5, and all of those are passes. F and N carry 0 points until the course is cleared. W, U and P have no effect on GPA.',
  ],
  [
    'how are GPA and CGPA worked out?',
    'multiply each course’s grade points by its credits, add them up and divide by the credits registered. GPA does that for one semester, CGPA does it across all semesters, and both are rounded up to two decimals.',
  ],
  [
    'how do i convert VIT CGPA to percentage?',
    'multiply your CGPA by 10, so a 9.00 CGPA is 90.0%. the calculator shows the percentage beside both your semester GPA and your cumulative CGPA.',
  ],
  [
    'do F or N grades stay in my CGPA?',
    <>
      F and N courses count as 0 points until cleared, and a repeated course counts once. to see how
      marks out of 100 turn into grades, use the{' '}
      <Link href="/features/vtop/relative-grading">relative grading calculator</Link>.
    </>,
  ],
]

export default function GradesPage() {
  return (
    <FeaturePage
      at="smv"
      about="your grades"
      guides={['grading', 'minor-and-honours', 'placements']}
      path="/features/vtop/grades"
      title="VIT CGPA calculator"
      note="pick the grades you expect and see your GPA, CGPA and percentage."
      questions={['what is my CGPA', 'show CAT 1 marks', 'what do i need for a 9 CGPA']}
      answers={answers}
    >
      <GpaPlanner />
    </FeaturePage>
  )
}
