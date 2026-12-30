'use client'

import { useState, useCallback, useEffect, useRef } from 'react'
import Link from 'next/link'
import { ArrowLeft, ChevronRight, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useHydrationSafeField } from '@/lib/hydration-safe'
import {
  normalizePaper,
  readPaperSearchResponse,
  type CourseCandidate,
  type NormalizedPaper,
} from './paper-search-response'
import { PaperList, PaperListSkeleton } from './paper-list'

const COMMON_COURSES = [
  { code: 'BCSE202L', name: 'Data Structures and Algorithms' },
  { code: 'BCSE302L', name: 'Database Systems' },
  { code: 'BCSE303L', name: 'Operating Systems' },
  { code: 'BCSE308L', name: 'Computer Networks' },
  { code: 'BCSE306L', name: 'Artificial Intelligence' },
  { code: 'BCSE209L', name: 'Machine Learning' },
  { code: 'BMAT101L', name: 'Calculus' },
  { code: 'BPHY101L', name: 'Engineering Physics' },
] as const

type SearchState =
  | { status: 'idle' }
  | { status: 'loading'; query: string }
  | { status: 'ambiguous'; query: string; candidates: CourseCandidate[] }
  | {
      status: 'results'
      query: string
      courseCode: string
      papers: NormalizedPaper[]
      partial: boolean
    }
  | { status: 'empty'; query: string; message: string }
  | { status: 'error'; query: string; message: string }

function syncQueryParam(query: string) {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  if (query.trim()) url.searchParams.set('q', query.trim())
  else url.searchParams.delete('q')
  window.history.replaceState(null, '', url.pathname + url.search)
}

export function PastPapersClient() {
  const {
    id: searchInputId,
    value: searchQuery,
    setValue: setSearchQuery,
  } = useHydrationSafeField()
  const [state, setState] = useState<SearchState>({ status: 'idle' })
  const abortRef = useRef<AbortController | null>(null)
  const skipNextDebounceRef = useRef(false)

  const runSearch = useCallback(async (rawQuery: string) => {
    const trimmed = rawQuery.trim()
    abortRef.current?.abort()

    if (!trimmed) {
      syncQueryParam('')
      setState({ status: 'idle' })
      return
    }

    syncQueryParam(trimmed)
    const controller = new AbortController()
    abortRef.current = controller
    setState({ status: 'loading', query: trimmed })

    try {
      const response = await fetch(
        `/api/public/papers/search?q=${encodeURIComponent(trimmed)}`,
        { signal: controller.signal }
      )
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
          message: `No course matched "${trimmed}". Try a course code like BCSE302L.`,
        })
        return
      }

      if (!response.ok) {
        setState({
          status: 'error',
          query: trimmed,
          message: data.message || 'Could not load papers. Try again.',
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
          message: `No papers found for ${data.courseCode || trimmed}.`,
        })
        return
      }

      setState({
        status: 'results',
        query: trimmed,
        courseCode: data.courseCode || trimmed.toUpperCase(),
        papers,
        partial: Boolean(data.partial),
      })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setState({
        status: 'error',
        query: trimmed,
        message: 'Could not load papers. Try again.',
      })
    }
  }, [])

  // Restore initial ?q= from URL on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const initial = params.get('q')?.trim()
    if (initial) {
      skipNextDebounceRef.current = true
      setSearchQuery(initial)
      void runSearch(initial)
    }
    return () => abortRef.current?.abort()
  }, [runSearch, setSearchQuery])

  // Live search after typing pauses
  useEffect(() => {
    if (skipNextDebounceRef.current) {
      skipNextDebounceRef.current = false
      return
    }
    const trimmed = searchQuery.trim()
    if (!trimmed) {
      abortRef.current?.abort()
      syncQueryParam('')
      setState({ status: 'idle' })
      return
    }
    if (trimmed.length < 2) return

    const timer = window.setTimeout(() => {
      void runSearch(trimmed)
    }, 350)
    return () => window.clearTimeout(timer)
  }, [searchQuery, runSearch])

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    skipNextDebounceRef.current = true
    void runSearch(searchQuery)
  }

  const handlePickCandidate = (candidate: CourseCandidate) => {
    skipNextDebounceRef.current = true
    setSearchQuery(candidate.code)
    void runSearch(candidate.code)
  }

  const handleClear = () => {
    skipNextDebounceRef.current = true
    setSearchQuery('')
    abortRef.current?.abort()
    syncQueryParam('')
    setState({ status: 'idle' })
  }

  return (
    <div
      className="min-h-[100dvh] bg-background text-foreground overflow-y-auto"
      data-allow-touch-scroll
    >
      <main id="main-content" className="max-w-[820px] mx-auto px-5 sm:px-6 py-8 sm:py-16 pb-24">
        <header className="mb-8">
          <Link
            href="/features"
            className="inline-flex items-center gap-2 min-h-[44px] -ml-2 px-2 text-[14px] text-muted-foreground hover:text-foreground transition-colors duration-150"
          >
            <ArrowLeft className="w-4 h-4" />
            features
          </Link>
          <h1 className="mt-2 text-[28px] font-semibold leading-[1.2] tracking-[-0.04em]">
            past papers
          </h1>
        </header>

        <form onSubmit={handleSubmit} className="mb-8 space-y-2">
          <label
            htmlFor={searchInputId}
            className="block text-[13px] font-medium text-muted-foreground"
          >
            course code or name
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                id={searchInputId}
                type="text"
                inputMode="search"
                value={searchQuery}
                onChange={event => setSearchQuery(event.target.value)}
                placeholder="BCSE302L or Database Systems"
                autoComplete="off"
                className="w-full min-h-[44px] rounded-[10px] border border-border bg-card px-3.5 pr-10 text-[16px] text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring transition-colors duration-150"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={handleClear}
                  aria-label="Clear search"
                  className="absolute right-0 top-0 h-full min-w-[44px] inline-flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors duration-150"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <Button
              type="submit"
              disabled={!searchQuery.trim() || state.status === 'loading'}
              className="min-h-[44px] px-5 rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/90 text-[15px] font-medium shrink-0"
            >
              search
            </Button>
          </div>
        </form>

        {state.status === 'loading' && <PaperListSkeleton />}

        {state.status === 'ambiguous' && (
          <section aria-label="Matching courses" className="space-y-3">
            <h2 className="text-[18px] font-semibold leading-[1.4]">choose a course</h2>
            <div className="divide-y divide-border border-t border-b border-border">
              {state.candidates.map(candidate => (
                <button
                  key={candidate.code}
                  type="button"
                  onClick={() => handlePickCandidate(candidate)}
                  className="w-full min-h-[52px] py-3 flex items-center justify-between gap-4 text-left hover:bg-secondary/50 transition-colors duration-150"
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-mono text-primary">{candidate.code}</div>
                    <div className="text-[15px] leading-[1.45] text-foreground break-words">
                      {candidate.name}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                </button>
              ))}
            </div>
          </section>
        )}

        {state.status === 'results' && (
          <section aria-label={`Papers for ${state.courseCode}`} className="space-y-6">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-[18px] font-semibold leading-[1.4] font-mono">
                {state.courseCode}
              </h2>
              <Link
                href={`/features/past-papers/course/${state.courseCode.toLowerCase()}`}
                className="inline-flex items-center min-h-[44px] text-[13px] text-primary hover:underline underline-offset-2"
              >
                open course page
              </Link>
            </div>
            <PaperList papers={state.papers} partial={state.partial} />
          </section>
        )}

        {state.status === 'empty' && (
          <p className="text-[15px] text-muted-foreground py-6 border-t border-border">
            {state.message}
          </p>
        )}

        {state.status === 'error' && (
          <div className="py-6 border-t border-border space-y-3" role="alert">
            <p className="text-[15px] text-destructive">{state.message}</p>
            <Button
              type="button"
              variant="outline"
              onClick={() => void runSearch(state.query)}
              className="min-h-[44px] rounded-[10px] border-border"
            >
              try again
            </Button>
          </div>
        )}

        {state.status === 'idle' && (
          <section aria-label="Courses" className="space-y-3">
            <h2 className="text-[18px] font-semibold leading-[1.4]">courses</h2>
            <div className="divide-y divide-border border-t border-b border-border">
              {COMMON_COURSES.map(course => (
                <Link
                  key={course.code}
                  href={`/features/past-papers/course/${course.code.toLowerCase()}`}
                  prefetch={false}
                  className="flex items-center justify-between gap-4 min-h-[52px] py-3 hover:bg-secondary/50 transition-colors duration-150"
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-mono text-primary">{course.code}</div>
                    <div className="text-[15px] leading-[1.45] text-foreground break-words">
                      {course.name}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
