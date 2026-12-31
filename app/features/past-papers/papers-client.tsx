'use client'

import { Bones } from '@/components/ui/pending'
import { useState, useCallback, useEffect, useRef, type ReactNode } from 'react'
import Link from 'next/link'
import { Search, X } from '@/components/icons'
import { publicTitle } from '@/components/public-shell'
import { useHydrationSafeField } from '@/lib/hydration-safe'
import { PaperCard, cleanCourseTitle } from '@/components/paper-row'
import {
  normalizePaper,
  readPaperSearchResponse,
  type CourseCandidate,
  type NormalizedPaper,
} from './paper-search-response'
import { courseCell, courseGrid, CourseName } from './course-name'
import { keepInUrl } from './filters-in-url'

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

export function PastPapersClient({
  popular,
  children,
}: {
  popular: [code: string, name: string][]
  children: ReactNode
}) {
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

  const runSearch = useCallback(
    async (rawQuery: string) => {
      const trimmed = rawQuery.trim()
      lastSearchRef.current = trimmed
      abortRef.current?.abort()

      if (!trimmed) {
        keepInUrl({ q: null, exam: null, year: null })
        setState({ status: 'idle' })
        return
      }

      keepInUrl({ q: trimmed })
      const controller = new AbortController()
      abortRef.current = controller
      setState({ status: 'loading', query: trimmed })

      try {
        const response = await fetch(`/api/public/papers/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        })
        const data = readPaperSearchResponse(await response.json().catch(() => null))

        if (controller.signal.aborted) return

        if (
          response.status === 400 &&
          data.error === 'ambiguous_course' &&
          data.candidates?.length
        ) {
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
          popular.find(([code]) => code === courseCode)?.[1] ||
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
    },
    [popular]
  )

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
    keepInUrl({ exam: null, year: null })
    void runSearch(searchQuery)
  }

  const handleClear = () => {
    setSearchQuery('')
    void runSearch('')
  }

  const handleFilterChange = useCallback((exam: string | null, year: string | null) => {
    keepInUrl({ exam, year })
  }, [])

  return (
    <>
      <h1 className={publicTitle}>past papers</h1>
      <p className="mt-5 max-w-[34rem] text-pretty text-[1.0625rem] leading-relaxed text-muted-foreground">
        CAT 1, CAT 2 and FAT question papers from earlier years at VIT Vellore, by course.
      </p>

      <form onSubmit={handleSubmit} role="search" className="relative mb-12 mt-9 max-w-[46rem]">
        <input
          id={searchInputId}
          type="search"
          aria-label="course code or name"
          value={searchQuery}
          onChange={event => setSearchQuery(event.target.value)}
          placeholder="course code or name"
          autoComplete="off"
          className="h-16 w-full rounded-[22px] border-0 bg-background pl-6 pr-16 text-xl font-light text-foreground shadow-lift placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
        />
        {searchQuery ? (
          <button
            type="button"
            onClick={handleClear}
            aria-label="clear search"
            className="absolute right-2.5 top-2.5 grid size-11 place-items-center rounded-2xl text-muted-foreground transition-colors duration-150 hover:text-foreground"
          >
            <X size={18} aria-hidden />
          </button>
        ) : (
          <Search
            size={20}
            aria-hidden
            className="pointer-events-none absolute right-6 top-[1.375rem] text-muted-foreground"
          />
        )}
      </form>

      <div aria-live="polite">
        {state.status === 'loading' && (
          <Bones
            of="papers"
            widths={[42, 88, 81, 74, 85]}
            className="min-h-[32rem] content-start gap-7 rounded-[28px] bg-background p-7 shadow-lift"
          />
        )}

        {state.status === 'ambiguous' && (
          <section aria-label="matching courses">
            <h2 className="mb-4 text-xl">which one?</h2>
            <ul className={courseGrid}>
              {state.candidates.map(({ code, name }) => (
                <li key={code}>
                  <Link
                    href={`/features/past-papers/course/${code.toLowerCase()}`}
                    prefetch={false}
                    className={courseCell}
                  >
                    <CourseName code={code} name={name} />
                  </Link>
                </li>
              ))}
            </ul>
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
              className="inline-flex min-h-[2.75rem] items-center rounded-[10px] px-2 font-medium text-primary hover:bg-secondary"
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
              className="inline-flex min-h-[2.75rem] items-center rounded-[10px] px-2.5 font-medium text-primary hover:bg-secondary"
            >
              retry
            </button>
          </div>
        )}

        {state.status === 'idle' && (
          <>
            <ul aria-label="courses" className={courseGrid}>
              {popular.map(([code, name]) => (
                <li key={code}>
                  <Link
                    href={`/features/past-papers/course/${code.toLowerCase()}`}
                    prefetch={false}
                    className={courseCell}
                  >
                    <CourseName code={code} name={name} />
                  </Link>
                </li>
              ))}
            </ul>
            {children}
          </>
        )}
      </div>
    </>
  )
}
