'use client'

import { Bones } from '@/components/ui/pending'
import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft } from '@/components/icons'
import { PaperCard } from '@/components/paper-row'
import {
  normalizePaper,
  readPaperSearchResponse,
  type NormalizedPaper,
} from './paper-search-response'

interface CoursePapersClientProps {
  courseCode?: string
  courseName: string
  askPrompt: string
  queryParam?: 'q' | 'course'
}

export function CoursePapersClient({
  courseCode,
  courseName,
  askPrompt,
  queryParam = 'q',
}: CoursePapersClientProps) {
  const router = useRouter()
  const [papers, setPapers] = useState<NormalizedPaper[]>([])
  const [partial, setPartial] = useState(false)
  const [loading, setLoading] = useState(Boolean(courseCode))
  const [error, setError] = useState<string | null>(null)
  const [initialFilters, setInitialFilters] = useState<{
    exam: string | null
    year: string | null
  }>({ exam: null, year: null })

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    setInitialFilters({ exam: params.get('exam'), year: params.get('year') })
  }, [])

  const fetchPapers = useCallback(async () => {
    if (!courseCode) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)

    try {
      const response = await fetch(
        `/api/public/papers/search?${queryParam}=${encodeURIComponent(courseCode)}`
      )
      const data = readPaperSearchResponse(await response.json().catch(() => null))
      if (!response.ok) throw new Error(data.message?.toLowerCase() || 'could not load papers.')

      const normalized = (data.papers ?? [])
        .map(normalizePaper)
        .filter((paper): paper is NormalizedPaper => paper !== null)

      setPartial(Boolean(data.partial))
      setPapers(normalized)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'could not load papers.')
    } finally {
      setLoading(false)
    }
  }, [courseCode, queryParam])

  useEffect(() => {
    void fetchPapers()
  }, [fetchPapers])

  const handleFilterChange = useCallback((exam: string | null, year: string | null) => {
    const url = new URL(window.location.href)
    if (exam) url.searchParams.set('exam', exam)
    else url.searchParams.delete('exam')
    if (year) url.searchParams.set('year', year)
    else url.searchParams.delete('year')
    window.history.replaceState(null, '', url.pathname + url.search)
  }, [])

  const handleAskInChat = () => {
    sessionStorage.setItem('prefilled-query', askPrompt)
    router.push('/')
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/features/past-papers"
          className="inline-flex min-h-[2.75rem] items-center gap-1.5 rounded-[10px] px-2 -ml-2 text-[0.875rem] text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          past papers
        </Link>
        <button
          type="button"
          onClick={handleAskInChat}
          className="inline-flex min-h-[2.75rem] items-center rounded-[10px] border border-edge px-3.5 text-[0.875rem] font-medium text-foreground transition-colors duration-150 hover:bg-secondary"
        >
          ask in chat
        </button>
      </div>

      <h1 className="sr-only">{courseCode ? `${courseCode} ${courseName}` : courseName}</h1>

      <div aria-live="polite">
        {loading && (
          <Bones
            of="papers"
            widths={[42, 88, 81, 74, 85]}
            className="gap-7 rounded-[20px] bg-popover p-6"
          />
        )}

        {error && !loading && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 text-[0.9375rem] text-foreground"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void fetchPapers()}
              className="inline-flex min-h-[2.75rem] items-center rounded-[10px] px-2.5 font-medium text-primary hover:bg-secondary"
            >
              retry
            </button>
          </div>
        )}

        {!loading && !error && papers.length === 0 && (
          <div className="space-y-2 text-[0.9375rem] text-muted-foreground">
            <p>no papers found for {courseCode || courseName}.</p>
            <Link
              href="/features/past-papers"
              className="inline-flex min-h-[2.75rem] items-center font-medium text-primary hover:underline underline-offset-2"
            >
              all courses
            </Link>
          </div>
        )}

        {!loading && !error && papers.length > 0 && (
          <PaperCard
            pageSize={12}
            title={courseName.toLowerCase()}
            courseCode={courseCode}
            papers={papers}
            partial={partial}
            initialExam={initialFilters.exam}
            initialYear={initialFilters.year}
            onFilterChange={handleFilterChange}
          />
        )}
      </div>
    </>
  )
}
