'use client'

import { useMemo, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import {
  compareExamTypes,
  compareYearsDesc,
  groupPapersByExamAndYear,
  type NormalizedPaper,
} from './paper-search-response'
import { cn } from '@/lib/utils'

interface PaperListProps {
  papers: NormalizedPaper[]
  partial?: boolean
  initialExam?: string | null
  initialYear?: string | null
  onFilterChange?: (exam: string | null, year: string | null) => void
}

const DEFAULT_VISIBLE_LIMIT = 12

export function PaperListSkeleton() {
  return (
    <div className="divide-y divide-border border-t border-b border-border" aria-busy="true">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="py-3.5 space-y-2">
          <div className="h-4 w-3/4 rounded bg-secondary animate-pulse" />
          <div className="h-3.5 w-1/3 rounded bg-secondary animate-pulse" />
        </div>
      ))}
    </div>
  )
}

export function PaperList({
  papers,
  partial,
  initialExam = null,
  initialYear = null,
  onFilterChange,
}: PaperListProps) {
  const [selectedExam, setSelectedExam] = useState<string | null>(initialExam)
  const [selectedYear, setSelectedYear] = useState<string | null>(initialYear)
  const [showAll, setShowAll] = useState(false)

  const examTypes = useMemo(() => {
    const unique = Array.from(new Set(papers.map(paper => paper.examType)))
    return unique.sort(compareExamTypes)
  }, [papers])

  const years = useMemo(() => {
    const unique = Array.from(
      new Set(papers.map(paper => paper.year).filter((year): year is string => Boolean(year)))
    )
    return unique.sort(compareYearsDesc)
  }, [papers])

  const activeExam = selectedExam && examTypes.includes(selectedExam) ? selectedExam : null
  const activeYear = selectedYear && years.includes(selectedYear) ? selectedYear : null

  const filtered = useMemo(() => {
    return papers.filter(paper => {
      if (activeExam && paper.examType !== activeExam) return false
      if (activeYear && paper.year !== activeYear) return false
      return true
    })
  }, [papers, activeExam, activeYear])

  // Papers of one course usually share its name, so lead with what tells them apart.
  const sameTitle = papers.every(paper => paper.title === papers[0]?.title)
  const visiblePapers = showAll ? filtered : filtered.slice(0, DEFAULT_VISIBLE_LIMIT)
  const remainingCount = filtered.length - visiblePapers.length
  const grouped = useMemo(() => groupPapersByExamAndYear(visiblePapers), [visiblePapers])

  const updateExam = (exam: string | null) => {
    setSelectedExam(exam)
    setShowAll(false)
    onFilterChange?.(exam, activeYear)
  }

  const updateYear = (year: string | null) => {
    setSelectedYear(year)
    setShowAll(false)
    onFilterChange?.(activeExam, year)
  }

  return (
    <div className="space-y-6">
      {(examTypes.length > 1 || years.length > 1) && (
        <div className="space-y-3">
          {examTypes.length > 1 && (
            <div
              className="flex items-center gap-1 overflow-x-auto border-b border-border"
              role="tablist"
              aria-label="Filter by exam"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeExam === null}
                onClick={() => updateExam(null)}
                className={cn(
                  'min-h-[44px] px-3 text-[14px] whitespace-nowrap border-b-2 -mb-px transition-colors duration-150',
                  activeExam === null
                    ? 'border-primary text-foreground font-medium'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                )}
              >
                all
              </button>
              {examTypes.map(exam => (
                <button
                  key={exam}
                  type="button"
                  role="tab"
                  aria-selected={activeExam === exam}
                  onClick={() => updateExam(exam === activeExam ? null : exam)}
                  className={cn(
                    'min-h-[44px] px-3 text-[14px] whitespace-nowrap border-b-2 -mb-px transition-colors duration-150',
                    activeExam === exam
                      ? 'border-primary text-foreground font-medium'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  )}
                >
                  {exam}
                </button>
              ))}
            </div>
          )}

          {years.length > 1 && (
            <div
              className="flex items-center gap-1 overflow-x-auto"
              role="group"
              aria-label="Filter by year"
            >
              <button
                type="button"
                aria-pressed={activeYear === null}
                onClick={() => updateYear(null)}
                className={cn(
                  'min-h-[44px] px-3 rounded-[8px] text-[13px] whitespace-nowrap transition-colors duration-150',
                  activeYear === null
                    ? 'bg-secondary text-foreground font-medium'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                all years
              </button>
              {years.map(year => (
                <button
                  key={year}
                  type="button"
                  aria-pressed={activeYear === year}
                  onClick={() => updateYear(year === activeYear ? null : year)}
                  className={cn(
                    'min-h-[44px] px-3 rounded-[8px] text-[13px] tabular-nums whitespace-nowrap transition-colors duration-150',
                    activeYear === year
                      ? 'bg-secondary text-foreground font-medium'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {year}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {partial && (
        <p className="text-[13px] text-muted-foreground">
          some sources are down.
        </p>
      )}

      {filtered.length === 0 ? (
        <p className="text-[15px] text-muted-foreground py-6 border-t border-border">
          No papers match this filter.
        </p>
      ) : (
        <div className="space-y-8">
          {grouped.map(examGroup => (
            <section key={examGroup.examType} aria-label={examGroup.examType}>
              <div className="flex items-baseline justify-between gap-2 pb-2">
                <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
                  {examGroup.examType}
                </h2>
                <span className="text-[13px] text-muted-foreground tabular-nums">
                  {examGroup.count}
                </span>
              </div>

              <div className="divide-y divide-border border-t border-b border-border">
                {examGroup.years.flatMap(yearGroup =>
                  yearGroup.papers.map((paper, index) => (
                    <a
                      key={`${paper.url}-${index}`}
                      href={paper.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center justify-between gap-4 min-h-[52px] py-3 hover:bg-secondary/50 transition-colors duration-150"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[15px] leading-[1.45] text-foreground group-hover:text-primary transition-colors duration-150 break-words">
                          {sameTitle ? [paper.year, paper.metadata].filter(Boolean).join('  ') || paper.title : paper.title}
                        </div>
                        {!sameTitle && (paper.year || paper.metadata) && (
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-muted-foreground">
                            {paper.year && <span className="tabular-nums">{paper.year}</span>}
                            {paper.metadata && <span className="truncate">{paper.metadata}</span>}
                          </div>
                        )}
                      </div>
                      <ArrowUpRight
                        className="w-4 h-4 text-muted-foreground group-hover:text-foreground shrink-0 transition-colors duration-150"
                        aria-hidden="true"
                      />
                    </a>
                  ))
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      {remainingCount > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="min-h-[44px] px-4 rounded-[10px] border border-border text-[14px] text-foreground hover:bg-secondary transition-colors duration-150"
          >
            show {remainingCount} more
          </button>
        </div>
      )}
    </div>
  )
}
