import type { Metadata } from 'next'
import { FeaturePageTemplate } from '@/components/feature-page-template'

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
    <FeaturePageTemplate
      title="grades"
      queries={[
        'show my grades',
        'what is my cgpa',
        'show cat 1 marks',
        'show fat marks',
        'grade history',
      ]}
      breadcrumb={[
        { label: 'features', href: '/features' },
        { label: 'vtop', href: '/features/vtop' },
      ]}
    />
  )
}
