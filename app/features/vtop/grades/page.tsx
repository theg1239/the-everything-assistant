import type { Metadata } from 'next'
import { FeaturePage } from '@/components/public/feature-page'
import { GpaPlanner } from '@/components/public/gpa-planner'

export const metadata: Metadata = {
  title: 'grades',
  description: 'Check semester grades, CAT and FAT marks, and CGPA history from VTOP.',
  openGraph: {
    title: 'grades | the everything assistant',
    description: 'Check semester grades, CAT and FAT marks, and CGPA history from VTOP.',
    url: 'https://www.everything-assistant.com/features/vtop/grades',
  },
  alternates: {
    canonical: 'https://www.everything-assistant.com/features/vtop/grades',
  },
}

export default function GradesPage() {
  return (
    <FeaturePage
      title="grades"
      note="try the grades you expect. add your cgpa to see where it lands."
      questions={['what is my cgpa', 'show cat 1 marks', 'what do i need for a 9 cgpa']}
    >
      <GpaPlanner />
    </FeaturePage>
  )
}
