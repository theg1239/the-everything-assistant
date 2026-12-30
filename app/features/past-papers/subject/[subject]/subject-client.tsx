'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  normalizePaper,
  readPaperSearchResponse,
  type NormalizedPaper,
} from '../../paper-search-response'
import { PaperList, PaperListSkeleton } from '../../paper-list'

interface SubjectData {
  name: string
  fullName: string
  description: string
}

interface SubjectPageClientProps {
  subject: string
  data: SubjectData
}

const SUBJECT_COURSE_MAP: Record<string, string> = {
  mathematics: 'BMAT101L',
  physics: 'BPHY101L',
  chemistry: 'BCHY101L',
  calculus: 'BMAT101L',
  'linear-algebra': 'BMAT201L',
  'probability-statistics': 'BMAT202L',
  'discrete-mathematics': 'BMAT205L',
  'computer-science': 'BCSE102L',
  'data-structures': 'BCSE202L',
  'database-systems': 'BCSE302L',
  'operating-systems': 'BCSE303L',
  'computer-networks': 'BCSE308L',
  'computer-architecture': 'BCSE205L',
  'theory-of-computation': 'BCSE304L',
  'compiler-design': 'BCSE307L',
  'software-engineering': 'BCSE301L',
  'machine-learning': 'BCSE209L',
  'artificial-intelligence': 'BCSE306L',
  'deep-learning': 'BCSE332L',
  'data-mining': 'BCSE208L',
  'digital-electronics': 'BECE102L',
  microprocessors: 'BECE204L',
  'vlsi-design': 'BECE303L',
  'signals-systems': 'BECE301L',
  'embedded-systems': 'BCSE305L',
  'web-technologies': 'BITE304L',
  'information-security': 'BCSE317L',
  cryptography: 'BCSE309L',
  'cloud-computing': 'BITE412L',
  'internet-of-things': 'BCSE401L',
  'big-data': 'BCSE402L',
}

export default function SubjectPageClient({ subject, data }: SubjectPageClientProps) {
  const router = useRouter()
  const courseCode = SUBJECT_COURSE_MAP[subject]
  const [papers, setPapers] = useState<NormalizedPaper[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [partial, setPartial] = useState(false)
  const [initialFilters, setInitialFilters] = useState<{
    exam: string | null
    year: string | null
  }>({ exam: null, year: null })

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    setInitialFilters({
      exam: params.get('exam'),
      year: params.get('year'),
    })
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
        `/api/public/papers/search?course=${encodeURIComponent(courseCode)}`
      )
      const result = readPaperSearchResponse(await response.json().catch(() => null))
      if (!response.ok) {
        throw new Error(result.message || 'Could not load papers.')
      }

      const normalized = (result.papers ?? [])
        .map(normalizePaper)
        .filter((paper): paper is NormalizedPaper => paper !== null)

      setPartial(Boolean(result.partial))
      setPapers(normalized)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load papers.')
    } finally {
      setLoading(false)
    }
  }, [courseCode])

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
    sessionStorage.setItem('prefilled-query', `find ${data.name.toLowerCase()} past papers`)
    router.push('/')
  }

  return (
    <div
      className="min-h-[100dvh] bg-background text-foreground overflow-y-auto"
      data-allow-touch-scroll
    >
      <main id="main-content" className="max-w-[820px] mx-auto px-5 sm:px-6 py-8 sm:py-16 pb-24">
        <header className="mb-8">
          <Link
            href="/features/past-papers"
            className="inline-flex items-center gap-2 min-h-[44px] -ml-2 px-2 text-[14px] text-muted-foreground hover:text-foreground transition-colors duration-150"
          >
            <ArrowLeft className="w-4 h-4" />
            past papers
          </Link>

          <div className="mt-2 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-[28px] font-semibold leading-[1.2] tracking-[-0.04em]">
                {data.fullName}
              </h1>
              {courseCode && (
                <p className="mt-1 text-[13px] font-mono text-muted-foreground">
                  <Link
                    href={`/features/past-papers/course/${courseCode.toLowerCase()}`}
                    className="hover:text-foreground underline underline-offset-2"
                  >
                    {courseCode}
                  </Link>
                </p>
              )}
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={handleAskInChat}
              className="min-h-[44px] px-4 rounded-[10px] border-border text-[14px] shrink-0 self-start"
            >
              ask in chat
            </Button>
          </div>
        </header>

        {loading && <PaperListSkeleton />}

        {error && !loading && (
          <div className="py-6 border-t border-border space-y-3" role="alert">
            <p className="text-[15px] text-destructive">{error}</p>
            <Button
              type="button"
              variant="outline"
              onClick={() => void fetchPapers()}
              className="min-h-[44px] rounded-[10px] border-border"
            >
              try again
            </Button>
          </div>
        )}

        {!loading && !error && papers.length === 0 && (
          <p className="text-[15px] text-muted-foreground py-6 border-t border-border">
            No papers found for {data.fullName}.
          </p>
        )}

        {!loading && !error && papers.length > 0 && (
          <PaperList
            papers={papers}
            partial={partial}
            initialExam={initialFilters.exam}
            initialYear={initialFilters.year}
            onFilterChange={handleFilterChange}
          />
        )}
      </main>
    </div>
  )
}
