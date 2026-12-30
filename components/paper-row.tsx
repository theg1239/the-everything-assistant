'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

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

function hashString(input: string): number {
  let h = 0
  for (let i = 0; i < input.length; i++) h = (h * 31 + input.charCodeAt(i)) | 0
  return Math.abs(h)
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function extractSlot(paper: PaperRowItem): string | undefined {
  if (paper.slot?.trim()) return paper.slot.trim().replace(/^slot\s+/i, '').toUpperCase()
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
    text = text.replace(new RegExp(`\\b${escapeRegExp(paper.year)}(?:\\s*[-/]\\s*(?:20)?\\d{2})?\\b`, 'g'), ' ')
  }
  if (slot) {
    text = text.replace(new RegExp(`\\b(?:slot\\s+)?${escapeRegExp(slot)}\\b`, 'gi'), ' ')
  }
  text = text
    .replace(/\b(?:cat[-\s]?[12]|fat|final|quiz|mid[-\s]?term|semester|vit|vellore)\b/gi, ' ')
    .replace(/[·|,/\u2014\u2013-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return text || undefined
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

export function PaperSymbol({ seed = 0 }: { seed?: number }) {
  const n = Math.abs(seed)
  return (
    <svg
      width={34}
      height={43}
      viewBox="0 0 36 45"
      aria-hidden="true"
      className="h-[43px] w-[34px] shrink-0 text-[#67588c] dark:text-muted-foreground"
    >
      <rect
        x="1"
        y="1"
        width="31"
        height="41"
        rx="2"
        fill="currentColor"
        opacity="0.38"
        transform="rotate(-6 17 22)"
      />
      <rect
        x="4"
        y="2"
        width="31"
        height="42"
        rx="2"
        className="fill-[#e4dff3] dark:fill-[#efedf8]"
      />
      <g stroke="#574f76" strokeWidth="1.1">
        <path d="M10 9h19M13 12h13" strokeWidth="1.6" />
        <path
          d={`M8 16h23M8 21h20M10 24h${12 + (n % 7)}M8 28h22M10 31h${17 - (n % 7)}M8 35h21M10 38h${12 + (n % 8)}`}
          opacity="0.7"
        />
      </g>
    </svg>
  )
}

export interface PaperRowProps {
  paper: PaperRowItem
  /** Show the paper's own title when rows in a list do not share a single course heading. */
  showTitle?: boolean
  /** Optional click handler (e.g. in-app reader in chat). When omitted, opens `paper.url` in a new tab. */
  onOpen?: (paper: PaperRowItem) => void
  /** Marks the currently inspected row. */
  active?: boolean
  /** Draws the 1px inset divider above the row. */
  divider?: boolean
  /** Deterministic seed for the small paper symbol. */
  index?: number
  className?: string
}

export function PaperRow({
  paper,
  showTitle = false,
  onOpen,
  active = false,
  divider = false,
  index,
  className,
}: PaperRowProps) {
  const exam = paper.examType && paper.examType !== 'Other' ? paper.examType : undefined
  const year = paper.year && paper.year !== 'unknown' ? paper.year : undefined
  const slot = extractSlot(paper)
  const extra = extractExtraDetail(paper, slot)
  const hasMetaLine = Boolean(exam || year || slot)
  const subtitle = [paper.source?.trim(), extra].filter(Boolean).join(' · ')
  const isPdf = /\.pdf(?:$|[?#])/i.test(paper.url)
  const seed = index ?? hashString(paper.url || paper.title)

  const rowClassName = cn(
    'relative flex w-full min-h-[68px] items-center gap-3 px-4 py-3 text-left transition-colors duration-150',
    'hover:bg-secondary/60 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-[-2px]',
    active && 'bg-primary/10 text-primary',
    divider &&
      "before:content-[''] before:absolute before:top-0 before:left-[62px] before:right-4 before:border-t before:border-border",
    className
  )

  const content = (
    <>
      <PaperSymbol seed={seed} />
      <span className="min-w-0 flex-1">
        {showTitle && paper.title && (
          <span className="block text-[0.9375rem] font-medium leading-[1.4] text-foreground break-words">
            {paper.title}
          </span>
        )}
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[0.9375rem] leading-[1.45]">
          {hasMetaLine ? (
            <>
              {exam && <span className="font-semibold text-foreground">{exam}</span>}
              {year && <span className="text-muted-foreground tabular-nums">{year}</span>}
              {slot && <span className="text-muted-foreground">slot {slot}</span>}
            </>
          ) : (
            <span className="font-medium text-foreground break-words">{paper.title}</span>
          )}
        </span>
        {subtitle && (
          <span className="mt-0.5 block text-[0.8125rem] leading-[1.45] text-muted-foreground break-words">
            {subtitle}
          </span>
        )}
      </span>
      {isPdf && (
        <span className="hidden sm:inline shrink-0 text-[0.8125rem] text-muted-foreground">
          PDF
        </span>
      )}
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </>
  )

  if (onOpen) {
    return (
      <button type="button" onClick={() => onOpen(paper)} className={rowClassName}>
        {content}
      </button>
    )
  }

  return (
    <a href={paper.url} target="_blank" rel="noopener noreferrer" className={rowClassName}>
      {content}
    </a>
  )
}

export interface PaperCardProps {
  title: string
  courseCode?: string
  papers: PaperRowItem[]
  partial?: boolean
  initialExam?: string | null
  initialYear?: string | null
  onFilterChange?: (exam: string | null, year: string | null) => void
  onOpenPaper?: (paper: PaperRowItem) => void
  activePaperUrl?: string | null
  headerAction?: ReactNode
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
  onOpenPaper,
  activePaperUrl,
  headerAction,
  pageSize = 3,
}: PaperCardProps) {
  const [selectedExam, setSelectedExam] = useState<string | null>(initialExam)
  const [selectedYear, setSelectedYear] = useState<string | null>(initialYear)
  const [page, setPage] = useState(0)

  const examTypes = useMemo(() => {
    const unique = Array.from(
      new Set(papers.map(paper => paper.examType || normalizeExamLabel(paper.title, paper.metadata)))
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
  const pagePapers = filtered.slice(start, start + pageSize)
  const hasPager = filtered.length > pageSize

  const distinctCodes = useMemo(
    () => new Set(papers.map(p => p.courseCode).filter(Boolean)).size,
    [papers]
  )
  const showRowTitles = distinctCodes > 1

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
            {title}
          </h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[0.8125rem] text-muted-foreground tabular-nums">
            {courseCode && <span>{courseCode}</span>}
            <span>
              {filtered.length} {filtered.length === 1 ? 'paper' : 'papers'}
            </span>
            {headerAction}
          </p>
        </div>

        {years.length > 0 && (
          <select
            aria-label="year"
            value={activeYear ?? ''}
            onChange={event => updateYear(event.target.value || null)}
            className="min-h-[44px] rounded-[10px] border-0 bg-transparent px-2 text-[0.875rem] text-muted-foreground hover:bg-secondary/60 hover:text-foreground cursor-pointer tabular-nums"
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
              'min-h-[44px] min-w-[44px] inline-flex items-center justify-center border-b-2 text-[0.8125rem] font-medium transition-colors duration-150',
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
                'min-h-[44px] min-w-[44px] inline-flex items-center justify-center border-b-2 text-[0.8125rem] font-medium transition-colors duration-150',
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

      <div
        className={cn(
          'overflow-hidden bg-popover text-popover-foreground',
          hasPager ? 'rounded-t-[20px]' : 'rounded-[20px]'
        )}
      >
        {pagePapers.length > 0 ? (
          pagePapers.map((paper, idx) => (
            <PaperRow
              key={`${paper.url}-${start + idx}`}
              paper={paper}
              showTitle={showRowTitles}
              onOpen={onOpenPaper}
              active={Boolean(activePaperUrl && activePaperUrl === paper.url)}
              divider={idx > 0}
              index={start + idx}
            />
          ))
        ) : (
          <div className="p-4 text-[0.9375rem] text-muted-foreground">
            <p>no papers</p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-1 inline-flex min-h-[44px] items-center text-[0.875rem] font-medium text-primary hover:underline underline-offset-2"
            >
              clear filters
            </button>
          </div>
        )}
      </div>

      {hasPager && (
        <div className="flex flex-wrap items-center justify-between gap-2 py-0.5 pl-4 pr-2 text-[0.8125rem] text-muted-foreground tabular-nums">
          <span>
            {start + 1}–{Math.min(filtered.length, start + pageSize)} of {filtered.length}
          </span>
          <div className="flex items-center">
            <button
              type="button"
              aria-label="previous papers"
              disabled={currentPage === 0}
              onClick={() => setPage(p => Math.max(0, p - 1))}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[10px] text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-40 disabled:hover:bg-transparent"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="next papers"
              disabled={currentPage >= maxPage}
              onClick={() => setPage(p => Math.min(maxPage, p + 1))}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[10px] text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-40 disabled:hover:bg-transparent"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
