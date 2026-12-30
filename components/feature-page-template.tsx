'use client'

import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface FeaturePageTemplateProps {
  title: string
  note?: string
  queries: string[]
  breadcrumb?: { label: string; href: string }[]
}

export function FeaturePageTemplate({
  title,
  note,
  queries,
  breadcrumb,
}: FeaturePageTemplateProps) {
  const router = useRouter()

  const handleQueryClick = (query: string) => {
    sessionStorage.setItem('prefilled-query', query)
    router.push('/')
  }

  const backHref = breadcrumb?.[breadcrumb.length - 1]?.href ?? '/features'
  const backLabel = breadcrumb?.[breadcrumb.length - 1]?.label ?? 'features'

  return (
    <div
      className="min-h-[100dvh] bg-background text-foreground overflow-y-auto"
      data-allow-touch-scroll
    >
      <main id="main-content" className="max-w-[820px] mx-auto px-5 sm:px-6 py-8 sm:py-16 pb-24">
        <header className="mb-8">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[14px] text-muted-foreground">
            <Link
              href={backHref}
              className="inline-flex items-center gap-2 min-h-[44px] -ml-2 px-2 hover:text-foreground transition-colors duration-150"
            >
              <ArrowLeft className="w-4 h-4" />
              {backLabel}
            </Link>
          </nav>

          <h1 className="mt-2 text-[28px] font-semibold leading-[1.2] tracking-[-0.04em]">
            {title}
          </h1>

          {note && (
            <p className="mt-3 text-[15px] leading-[1.45] text-muted-foreground max-w-2xl">
              {note}
            </p>
          )}
        </header>

        <section aria-label="Example prompts">
          <div className="divide-y divide-border border-t border-b border-border">
            {queries.map(query => (
              <button
                key={query}
                type="button"
                onClick={() => handleQueryClick(query)}
                className="w-full min-h-[48px] py-3 flex items-center justify-between gap-4 text-left text-[15px] leading-[1.45] text-foreground hover:bg-secondary/50 transition-colors duration-150"
              >
                <span>{query}</span>
                <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
              </button>
            ))}
          </div>
        </section>

        <div className="mt-8 flex items-center justify-between gap-4">
          <Button
            asChild
            className="min-h-[44px] px-5 rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/90 text-[15px] font-medium"
          >
            <Link href="/">open chat</Link>
          </Button>

          <Link
            href="/features"
            className="inline-flex items-center min-h-[44px] text-[13px] text-muted-foreground hover:text-foreground transition-colors duration-150"
          >
            all features
          </Link>
        </div>
      </main>
    </div>
  )
}
