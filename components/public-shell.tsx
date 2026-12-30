import Link from 'next/link'
import type { ReactNode } from 'react'

interface PublicShellProps {
  children: ReactNode
}

/** Shared top strip and 680px reading column for public pages (features, papers, updates, legal). */
export function PublicShell({ children }: PublicShellProps) {
  return (
    <div
      className="min-h-[100dvh] bg-background text-foreground overflow-y-auto"
      data-allow-touch-scroll
    >
      <header className="flex min-h-[58px] flex-wrap items-center justify-between gap-3 px-4 py-1.5">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center rounded-[10px] px-2 -ml-2 text-[0.9375rem] font-semibold tracking-[-0.02em] text-foreground hover:bg-secondary transition-colors duration-150"
        >
          the everything assistant
        </Link>
        <Link
          href="/login"
          className="inline-flex min-h-[44px] items-center rounded-[10px] px-2.5 -mr-2.5 text-[0.875rem] font-medium text-primary hover:bg-secondary transition-colors duration-150"
        >
          sign in
        </Link>
      </header>
      <main id="main-content" className="mx-auto w-full max-w-[680px] px-4 pt-8 pb-16 sm:pt-10">
        {children}
      </main>
    </div>
  )
}
