'use client'

import { useState, useCallback, useEffect, useRef } from 'react'
import Link from 'next/link'
import { ChevronRight, X } from '@/components/icons'
import { useHydrationSafeField } from '@/lib/hydration-safe'
import { PaperCard, cleanCourseTitle } from '@/components/paper-row'
import {
  normalizePaper,
  readPaperSearchResponse,
  type CourseCandidate,
  type NormalizedPaper,
} from './paper-search-response'

const COMMON_COURSES = [
  { code: 'BCSE202L', name: 'data structures and algorithms' },
  { code: 'BCSE302L', name: 'database systems' },
  { code: 'BCSE303L', name: 'operating systems' },
  { code: 'BCSE308L', name: 'computer networks' },
  { code: 'BCSE306L', name: 'artificial intelligence' },
  { code: 'BCSE209L', name: 'machine learning' },
  { code: 'BMAT101L', name: 'calculus' },
  { code: 'BPHY101L', name: 'engineering physics' },
] as const

const COMMON_COURSE_NAMES = new Map<string, string>(
  COMMON_COURSES.map(course => [course.code, course.name])
)

type SearchState =
  | { status: 'idle' }
  | { status: 'loading'; query: string }
  | { status: 'ambiguous'; query: string; candidates: CourseCandidate[] }
  | {
      status: 'results'
      query: string
      courseCode: string
      courseTitle: string
      papers: NormalizedPaper[]
      partial: boolean
    }
  | { status: 'empty'; query: string; message: string }
  | { status: 'error'; query: string; message: string }

function syncUrlParams(updates: Record<string, string | null>) {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  for (const [key, value] of Object.entries(updates)) {
    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
  }
  window.history.replaceState(null, '', url.pathname + url.search)
}

export function PastPapersClient() {
  const {
    id: searchInputId,
    value: searchQuery,
    setValue: setSearchQuery,
  } = useHydrationSafeField()
  const [state, setState] = useState<SearchState>({ status: 'idle' })
  const [initialFilters, setInitialFilters] = useState<{
    exam: string | null
    year: string | null
  }>({ exam: null, year: null })
  const abortRef = useRef<AbortController | null>(null)
  const lastSearchRef = useRef('')

  const runSearch = useCallback(async (rawQuery: string, knownTitle?: string) => {
    const trimmed = rawQuery.trim()
    lastSearchRef.current = trimmed
    abortRef.current?.abort()

    if (!trimmed) {
      syncUrlParams({ q: null, exam: null, year: null })
      setState({ status: 'idle' })
      return
    }

    syncUrlParams({ q: trimmed })
    const controller = new AbortController()
    abortRef.current = controller
    setState({ status: 'loading', query: trimmed })

    try {
      const response = await fetch(`/api/public/papers/search?q=${encodeURIComponent(trimmed)}`, {
        signal: controller.signal,
      })
      const data = readPaperSearchResponse(await response.json().catch(() => null))

      if (controller.signal.aborted) return

      if (response.status === 400 && data.error === 'ambiguous_course' && data.candidates?.length) {
        setState({
          status: 'ambiguous',
          query: trimmed,
          candidates: data.candidates,
        })
        return
      }

      if (response.status === 400 && data.error === 'unresolved_course_code') {
        setState({
          status: 'empty',
          query: trimmed,
          message: `no course matched "${trimmed}".`,
        })
        return
      }

      if (!response.ok) {
        setState({
          status: 'error',
          query: trimmed,
          message: data.message?.toLowerCase() || 'could not load papers.',
        })
        return
      }

      const papers = (data.papers ?? [])
        .map(normalizePaper)
        .filter((paper): paper is NormalizedPaper => paper !== null)

      if (papers.length === 0) {
        setState({
          status: 'empty',
          query: trimmed,
          message: `no papers found for ${data.courseCode || trimmed}.`,
        })
        return
      }

      const courseCode = data.courseCode || trimmed.toUpperCase()
      const derivedTitle =
        knownTitle ||
        COMMON_COURSE_NAMES.get(courseCode) ||
        cleanCourseTitle(papers[0]?.title || courseCode, courseCode)

      setState({
        status: 'results',
        query: trimmed,
        courseCode,
        courseTitle: derivedTitle.toLowerCase(),
        papers,
        partial: Boolean(data.partial),
      })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      const offline = typeof navigator !== 'undefined' && !navigator.onLine
      setState({
        status: 'error',
        query: trimmed,
        message: offline ? 'offline' : 'search failed',
      })
    }
  }, [])

  // Live search after typing pauses
  useEffect(() => {
    const trimmed = searchQuery.trim()
    if (trimmed === lastSearchRef.current) return
    if (!trimmed) {
      void runSearch('')
      return
    }
    if (trimmed.length < 2) return

    const timer = window.setTimeout(() => {
      if (trimmed !== lastSearchRef.current) void runSearch(trimmed)
    }, 350)
    return () => window.clearTimeout(timer)
  }, [searchQuery, runSearch])

  // Restore initial ?q= (and optional ?exam= / ?year=) from URL on mount.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    setInitialFilters({ exam: params.get('exam'), year: params.get('year') })
    const initial = params.get('q')?.trim()
    if (initial) {
      setSearchQuery(initial)
      void runSearch(initial)
    }
    return () => abortRef.current?.abort()
  }, [runSearch, setSearchQuery])

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    setInitialFilters({ exam: null, year: null })
    syncUrlParams({ exam: null, year: null })
    void runSearch(searchQuery)
  }

  const handlePickCandidate = (candidate: CourseCandidate) => {
    setInitialFilters({ exam: null, year: null })
    syncUrlParams({ exam: null, year: null })
    setSearchQuery(candidate.code)
    void runSearch(candidate.code, candidate.name)
  }

  const handleClear = () => {
    setSearchQuery('')
    void runSearch('')
  }

  const handleFilterChange = useCallback((exam: string | null, year: string | null) => {
    syncUrlParams({ exam, year })
  }, [])

  return (
    <>
      <h1 className="text-[1.75rem] font-semibold leading-[1.2] tracking-[-0.04em] text-foreground">
        past papers
      </h1>

      <form onSubmit={handleSubmit} className="mt-7 mb-8 flex flex-wrap items-end gap-3">
        <label
          htmlFor={searchInputId}
          className="grid min-w-[min(180px,100%)] flex-1 gap-1.5 text-[0.875rem] font-medium text-foreground"
        >
          course code or name
          <span className="relative flex items-center">
            <input
              id={searchInputId}
              type="search"
              inputMode="search"
              value={searchQuery}
              onChange={event => setSearchQuery(event.target.value)}
              placeholder="BCSE302L or database systems"
              autoComplete="off"
              className={`min-h-[48px] w-full rounded-[10px] border-0 bg-well px-3 py-2.5 text-[1rem] font-normal text-foreground placeholder:text-muted-foreground shadow-press [&::-webkit-search-cancel-button]:hidden ${searchQuery ? 'pr-11' : ''}`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="clear search"
                className="absolute right-0 top-0 inline-flex h-full min-w-[44px] items-center justify-center rounded-[10px] text-muted-foreground transition-colors duration-150 hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </span>
        </label>

        <button
          type="submit"
          disabled={!searchQuery.trim() || state.status === 'loading'}
          className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-[10px] bg-primary px-5 text-[0.9375rem] font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary/90 disabled:cursor-default disabled:opacity-55"
        >
          search
        </button>
      </form>

      <div aria-live="polite">
        {state.status === 'loading' && (
          <p aria-busy="true" className="text-[0.9375rem] text-muted-foreground">
            searching…
          </p>
        )}

        {state.status === 'ambiguous' && (
          <section aria-label="matching courses">
            <h2 className="mb-1 text-[1.3125rem] font-semibold leading-[1.3] tracking-[-0.035em] text-foreground">
              choose a course
            </h2>
            <div className="divide-y divide-border">
              {state.candidates.map(candidate => (
                <button
                  key={candidate.code}
                  type="button"
                  onClick={() => handlePickCandidate(candidate)}
                  className="flex min-h-[68px] w-full items-center justify-between gap-3 py-2.5 text-left transition-colors duration-150 hover:bg-secondary/60 focus-visible:outline-offset-[-2px]"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[1rem] font-medium leading-[1.4] text-foreground break-words">
                      {candidate.name.toLowerCase()}
                    </span>
                    <span className="mt-0.5 block text-[0.8125rem] text-muted-foreground">
                      {candidate.code}
                    </span>
                  </span>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </section>
        )}

        {state.status === 'results' && (
          <PaperCard
            pageSize={12}
            key={state.courseCode}
            title={state.courseTitle}
            courseCode={state.courseCode}
            papers={state.papers}
            partial={state.partial}
            initialExam={initialFilters.exam}
            initialYear={initialFilters.year}
            onFilterChange={handleFilterChange}
          />
        )}

        {state.status === 'empty' && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.9375rem] text-muted-foreground">
            <span>{state.message}</span>
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex min-h-[44px] items-center rounded-[10px] px-2 font-medium text-primary hover:bg-secondary"
            >
              all courses
            </button>
          </div>
        )}

        {state.status === 'error' && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 text-[0.9375rem] text-foreground"
          >
            <span>{state.message}</span>
            <button
              type="button"
              onClick={() => void runSearch(state.query)}
              className="inline-flex min-h-[44px] items-center rounded-[10px] px-2.5 font-medium text-primary hover:bg-secondary"
            >
              retry
            </button>
          </div>
        )}

        {state.status === 'idle' && (
          <section aria-label="courses">
            <h2 className="mb-1 text-[1.3125rem] font-semibold leading-[1.3] tracking-[-0.035em] text-foreground">
              courses
            </h2>
            <div className="divide-y divide-border">
              {COMMON_COURSES.map(course => (
                <Link
                  key={course.code}
                  href={`/features/past-papers/course/${course.code.toLowerCase()}`}
                  prefetch={false}
                  className="flex min-h-[68px] items-center justify-between gap-3 py-2.5 transition-colors duration-150 hover:bg-secondary/60 focus-visible:outline-offset-[-2px]"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[1rem] font-medium leading-[1.4] text-foreground break-words">
                      {course.name}
                    </span>
                    <span className="mt-0.5 block text-[0.8125rem] text-muted-foreground">
                      {course.code}
                    </span>
                  </span>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  )
}
