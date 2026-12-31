'use client'

import { PaperCard, type PaperRowItem } from '@/components/paper-row'
import { keepInUrl } from './filters-in-url'

export function CoursePapers({
  courseCode,
  papers,
  partial,
  exam,
  year,
}: {
  courseCode: string
  papers: PaperRowItem[]
  partial: boolean
  exam: string | null
  year: string | null
}) {
  return (
    <PaperCard
      pageSize={12}
      courseCode={courseCode}
      papers={papers}
      partial={partial}
      initialExam={exam}
      initialYear={year}
      onFilterChange={(exam, year) => keepInUrl({ exam, year })}
    />
  )
}
