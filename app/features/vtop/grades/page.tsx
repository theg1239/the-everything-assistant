import { linkPreview } from '@/lib/link-preview'
import { FeaturePage } from '@/components/public/feature-page'
import { GpaPlanner } from '@/components/public/gpa-planner'

export const metadata = linkPreview('grades', {
  title: 'grades',
  description: 'semester grades, CAT and FAT marks, and your CGPA.',
  path: '/features/vtop/grades',
})

export default function GradesPage() {
  return (
    <FeaturePage
      path="/features/vtop/grades"
      title="grades"
      note="try the grades you expect. add your cgpa to see where it lands."
      questions={['what is my cgpa', 'show cat 1 marks', 'what do i need for a 9 cgpa']}
    >
      <GpaPlanner />
    </FeaturePage>
  )
}
