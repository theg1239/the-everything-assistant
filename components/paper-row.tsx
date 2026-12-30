'use client'

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from '@/components/icons'
import { webUrl } from '@/lib/output-url'
import { cn } from '@/lib/utils'
import { FileLink } from './file-link'
import { fileNumbers } from './artifacts/paper-files'
import { Steady } from '@/components/ui/steady'

export interface PaperRowItem {
  title: string
  url: string
  source?: string
  examType?: string
  year?: string
  slot?: string
  metadata?: string
  courseCode?: string
}

export const EXAM_TYPE_ORDER = [
  'CAT-1',
  'CAT-2',
  'FAT',
  'CAT',
  'Quiz',
  'Mid-term',
  'Other',
] as const

export function normalizeExamLabel(...labels: (string | undefined)[]): string {
  const text = labels.filter(Boolean).join(' ').toLowerCase()
  if (/\bcat[-\s]?1\b/.test(text)) return 'CAT-1'
  if (/\bcat[-\s]?2\b/.test(text)) return 'CAT-2'
  if (/\bfat\b|\bfinal\b/.test(text)) return 'FAT'
  if (/\bcat\b/.test(text)) return 'CAT'
  if (/\bquiz\b/.test(text)) return 'Quiz'
  if (/\bmid/.test(text)) return 'Mid-term'
  return 'Other'
}

export function compareExamTypes(a: string, b: string): number {
  const ia = EXAM_TYPE_ORDER.indexOf(a as (typeof EXAM_TYPE_ORDER)[number])
  const ib = EXAM_TYPE_ORDER.indexOf(b as (typeof EXAM_TYPE_ORDER)[number])
  const ra = ia === -1 ? EXAM_TYPE_ORDER.length : ia
  const rb = ib === -1 ? EXAM_TYPE_ORDER.length : ib
  if (ra !== rb) return ra - rb
  return a.localeCompare(b)
}

export function compareYearsDesc(a: string, b: string): number {
  const na = Number(a)
  const nb = Number(b)
  if (Number.isFinite(na) && Number.isFinite(nb) && na > 0 && nb > 0) return nb - na
  if (Number.isFinite(na) && na > 0) return -1
  if (Number.isFinite(nb) && nb > 0) return 1
  return a.localeCompare(b)
}

const SLOT_PATTERN = /\b(?:slot\s+)?([A-G][1-2](?:\+T[A-G][1-2])?)\b/i

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function extractSlot(paper: PaperRowItem): string | undefined {
  if (paper.slot?.trim())
    return paper.slot
      .trim()
      .replace(/^slot\s+/i, '')
      .toUpperCase()
  for (const field of [paper.metadata, paper.title]) {
    if (!field) continue
    const match = field.match(SLOT_PATTERN)
    if (match?.[1]) return match[1].toUpperCase()
  }
  return undefined
}

function extractExtraDetail(paper: PaperRowItem, slot?: string): string | undefined {
  if (!paper.metadata) return undefined
  let text = paper.metadata
  if (paper.courseCode) {
    text = text.replace(new RegExp(`\\b${escapeRegExp(paper.courseCode)}\\b`, 'gi'), ' ')
  }
  if (paper.title) {
    text = text.replace(new RegExp(escapeRegExp(paper.title), 'gi'), ' ')
  }
  if (paper.year) {
    text = text.replace(
      new RegExp(`\\b${escapeRegExp(paper.year)}(?:\\s*[-/]\\s*(?:20)?\\d{2})?\\b`, 'g'),
      ' '
    )
  }
  if (slot) {
    text = text.replace(new RegExp(`\\b(?:slot\\s+)?${escapeRegExp(slot)}\\b`, 'gi'), ' ')
  }
  text = text
    .replace(/\b(?:cat[-\s]?[12]|fat|final|quiz|mid[-\s]?term|semester|vit|vellore)\b/gi, ' ')
    .replace(/[·|,/[\]\u2014\u2013-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const course = courseName(paper.title)
  return text && text.toLowerCase() !== course.toLowerCase() ? text : undefined
}

/** Strips trailing exam/year/slot/code tokens when deriving a single course heading from a paper title. */
export function cleanCourseTitle(raw: string, courseCode?: string): string {
  let text = raw.replace(/\.pdf$/i, '').trim()
  if (courseCode) {
    text = text.replace(new RegExp(`\\[?\\b${escapeRegExp(courseCode)}\\b\\]?`, 'gi'), ' ')
  }
  text = text
    .replace(/\b(?:cat[-\s]?[12]|fat|quiz|mid[-\s]?term)\b.*$/i, ' ')
    .replace(/\b(?:19|20)\d{2}\b.*$/, ' ')
    .replace(/[-\u2013\u2014·|]+$/, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return text || raw.trim()
}

const courseName = (title: string) => cleanCourseTitle(title.replace(/\s*\[\w+\]/g, ''))

export type PaperRowProps = {
  title: string
  exam?: string
  year?: string | number
  slot?: string
  archive?: string
  link?: string
}

export function PaperRow({ title, exam, year, slot, archive, link }: PaperRowProps) {
  const href = webUrl(link)
  const className =
    '[container-type:inline-size] flex min-h-11 w-full items-center gap-[min(.75rem,12px)] py-3 text-left hover:text-primary'
  const label = [title, exam, year, slot && 'slot ' + slot, archive].filter(Boolean).join(', ')
  const name = [exam ? courseName(title) : title, exam, year, slot && 'slot ' + slot]
    .filter(Boolean)
    .join(', ')
  const content = (
    <>
      <svg
        width="34"
        height="43"
        viewBox="0 0 34 43"
        fill="none"
        className="shrink-0 text-primary [@container(max-width:11rem)]:hidden"
        aria-hidden
      >
        <path d="M0 4L30 0l4 39-30 4Z" fill="currentColor" opacity=".22" />
        <path d="M3 5h30v37H3z" fill="currentColor" opacity=".13" />
        <path
          d="M12 10h12M8 14h20M8 18h20M8 22h14M8 27h17M8 31h20M8 35h15"
          stroke="currentColor"
          className="text-muted-foreground"
        />
      </svg>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline gap-x-3 text-[.9375rem]">
          <strong className="font-semibold">{exam || title}</strong>
          {year && <span className="text-muted-foreground">{year}</span>}
          {slot && <span className="text-muted-foreground">slot {slot}</span>}
        </span>
        {archive && <span className="block text-[.8125rem] text-muted-foreground">{archive}</span>}
      </span>
    </>
  )
  if (href)
    return (
      <FileLink aria-label={label} className={className} href={href} title={name}>
        {content}
      </FileLink>
    )
  return <div className={className}>{content}</div>
}

export interface PaperCardProps {
  /** Left out where the page is already headed by the course. */
  title?: string
  courseCode?: string
  papers: PaperRowItem[]
  partial?: boolean
  initialExam?: string | null
  initialYear?: string | null
  onFilterChange?: (exam: string | null, year: string | null) => void
  pageSize?: number
}

export function PaperCard({
  title,
  courseCode,
  papers,
  partial = false,
  initialExam = null,
  initialYear = null,
  onFilterChange,
  pageSize = 3,
}: PaperCardProps) {
  const [selectedExam, setSelectedExam] = useState<string | null>(initialExam)
  const [selectedYear, setSelectedYear] = useState<string | null>(initialYear)
  const [page, setPage] = useState(0)

  const examTypes = useMemo(() => {
    const unique = Array.from(
      new Set(
        papers.map(paper => paper.examType || normalizeExamLabel(paper.title, paper.metadata))
      )
    )
    return unique.sort(compareExamTypes)
  }, [papers])

  const years = useMemo(() => {
    const unique = Array.from(
      new Set(
        papers
          .map(paper => paper.year)
          .filter((year): year is string => Boolean(year && year !== 'unknown'))
      )
    )
    return unique.sort(compareYearsDesc)
  }, [papers])

  const activeExam = selectedExam && examTypes.includes(selectedExam) ? selectedExam : null
  const activeYear = selectedYear && years.includes(selectedYear) ? selectedYear : null

  const filtered = useMemo(() => {
    return papers
      .filter(paper => {
        const exam = paper.examType || normalizeExamLabel(paper.title, paper.metadata)
        if (activeExam && exam !== activeExam) return false
        if (activeYear && paper.year !== activeYear) return false
        return true
      })
      .sort((a, b) => {
        const examCmp = compareExamTypes(a.examType || 'Other', b.examType || 'Other')
        if (examCmp !== 0) return examCmp
        return compareYearsDesc(a.year || '', b.year || '')
      })
  }, [papers, activeExam, activeYear])

  const maxPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1)
  const currentPage = Math.min(page, maxPage)
  const start = currentPage * pageSize
  const count = `${filtered.length} ${filtered.length === 1 ? 'paper' : 'papers'}`
  const pagePapers = filtered.slice(start, start + pageSize)
  // Counted over every paper, so choosing an exam cannot remove the row of buttons.
  const hasPager = papers.length > pageSize

  const distinctCodes = useMemo(
    () => new Set(papers.map(p => p.courseCode).filter(Boolean)).size,
    [papers]
  )
  const showRowTitles = distinctCodes > 1

  const files = useMemo(
    () =>
      fileNumbers(
        papers,
        paper => {
          const slot = extractSlot(paper)
          return [
            paper.courseCode,
            paper.examType || paper.title,
            paper.year,
            slot,
            paper.source,
            extractExtraDetail(paper, slot),
          ].join('|')
        },
        paper => paper.url
      ),
    [papers]
  )

  const updateExam = (exam: string | null) => {
    setSelectedExam(exam)
    setPage(0)
    onFilterChange?.(exam, activeYear)
  }

  const updateYear = (year: string | null) => {
    setSelectedYear(year)
    setPage(0)
    onFilterChange?.(activeExam, year)
  }

  const clearFilters = () => {
    setSelectedExam(null)
    setSelectedYear(null)
    setPage(0)
    onFilterChange?.(null, null)
  }

  return (
    <section
      aria-label={courseCode ? `Papers for ${courseCode}` : title}
      className="rounded-[20px] bg-card text-card-foreground shadow-lift"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 px-4 pt-3.5 pb-1.5">
        <div className="min-w-0 flex-1 basis-[min(11rem,100%)]">
          <h2 className="text-[1.3125rem] font-semibold leading-[1.3] tracking-[-0.035em] text-foreground break-words">
            {title ?? count}
          </h2>
          {title && (
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[0.8125rem] text-muted-foreground tabular-nums">
              {courseCode && <span>{courseCode}</span>}
              <span>{count}</span>
            </p>
          )}
        </div>

        {years.length > 0 && (
          <select
            aria-label="year"
            value={activeYear ?? ''}
            onChange={event => updateYear(event.target.value || null)}
            className="min-h-[2.75rem] rounded-[10px] border-0 bg-transparent px-2 text-[0.875rem] text-muted-foreground hover:bg-secondary/60 hover:text-foreground cursor-pointer tabular-nums"
          >
            <option value="">all years</option>
            {years.map(year => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        )}
      </div>

      {examTypes.length > 1 && (
        <div
          className="flex flex-wrap items-center gap-x-4 px-4"
          role="tablist"
          aria-label="Filter by exam"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeExam === null}
            onClick={() => updateExam(null)}
            className={cn(
              'min-h-[2.75rem] min-w-[2.75rem] inline-flex items-center justify-center border-b-2 text-[0.8125rem] font-medium transition-colors duration-150',
              activeExam === null
                ? 'border-primary text-primary'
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
                'min-h-[2.75rem] min-w-[2.75rem] inline-flex items-center justify-center border-b-2 text-[0.8125rem] font-medium transition-colors duration-150',
                activeExam === exam
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              )}
            >
              {exam}
            </button>
          ))}
        </div>
      )}

      {partial && (
        <p className="px-4 pt-1.5 pb-2 text-[0.8125rem] text-muted-foreground">
          some sources are unavailable.
        </p>
      )}

      <Steady
        className={cn(
          'bg-popover px-4 text-popover-foreground',
          hasPager ? 'rounded-t-[20px]' : 'rounded-[20px]'
        )}
      >
        <div className="divide-y divide-border">
          {pagePapers.length > 0 ? (
            pagePapers.map((paper, idx) => {
              const exam = paper.examType && paper.examType !== 'Other' ? paper.examType : undefined
              const slot = extractSlot(paper)
              const detail = [
                showRowTitles && exam ? paper.title : undefined,
                paper.source?.trim(),
                extractExtraDetail(paper, slot),
                files.get(paper.url),
              ]
              return (
                <PaperRow
                  key={`${paper.url}-${start + idx}`}
                  title={paper.title}
                  exam={exam}
                  year={paper.year === 'unknown' ? undefined : paper.year}
                  slot={slot}
                  archive={detail.filter(Boolean).join(' · ')}
                  link={paper.url}
                />
              )
            })
          ) : (
            <div className="py-4 text-[0.9375rem] text-muted-foreground">
              <p>no papers</p>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-1 inline-flex min-h-[2.75rem] items-center text-[0.875rem] font-medium text-primary hover:underline underline-offset-2"
              >
                clear filters
              </button>
            </div>
          )}
        </div>
      </Steady>

      {hasPager && (
        <div className="flex flex-wrap items-center justify-between gap-2 py-0.5 pl-4 pr-2 text-[0.8125rem] text-muted-foreground tabular-nums">
          <span>
            {filtered.length && start + 1}–{Math.min(filtered.length, start + pageSize)} of{' '}
            {filtered.length}
          </span>
          <div className="flex items-center">
            <button
              type="button"
              aria-label="previous papers"
              disabled={currentPage === 0}
              onClick={() => setPage(p => Math.max(0, p - 1))}
              className="inline-flex min-h-[2.75rem] min-w-[2.75rem] items-center justify-center rounded-[10px] text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-40 disabled:hover:bg-transparent"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="next papers"
              disabled={currentPage >= maxPage}
              onClick={() => setPage(p => Math.min(maxPage, p + 1))}
              className="inline-flex min-h-[2.75rem] min-w-[2.75rem] items-center justify-center rounded-[10px] text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-40 disabled:hover:bg-transparent"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
