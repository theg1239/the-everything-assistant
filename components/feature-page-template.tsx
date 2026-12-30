'use client'

import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { PublicShell } from '@/components/public-shell'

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
    <PublicShell>
      <div className="mb-6">
        <nav aria-label="Breadcrumb">
          <Link
            href={backHref}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] px-2 -ml-2 text-[0.875rem] text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {backLabel}
          </Link>
        </nav>

        <h1 className="mt-1 text-[1.75rem] font-semibold leading-[1.2] tracking-[-0.04em] text-foreground">
          {title}
        </h1>

        {note && (
          <p className="mt-3 text-[0.9375rem] leading-[1.55] text-muted-foreground">
            {note}
          </p>
        )}
      </div>

      <section aria-label="Example prompts">
        <div className="divide-y divide-border border-t border-b border-border">
          {queries.map(query => (
            <button
              key={query}
              type="button"
              onClick={() => handleQueryClick(query)}
              className="flex min-h-[56px] w-full items-center justify-between gap-3 py-3 text-left text-[1rem] leading-[1.45] text-foreground transition-colors duration-150 hover:bg-secondary/60 focus-visible:outline-offset-[-2px]"
            >
              <span>{query}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-primary px-5 text-[0.9375rem] font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary/90"
        >
          open chat
        </Link>

        <Link
          href="/features"
          className="inline-flex min-h-[44px] items-center text-[0.875rem] text-muted-foreground transition-colors duration-150 hover:text-foreground"
        >
          all features
        </Link>
      </div>
    </PublicShell>
  )
}
