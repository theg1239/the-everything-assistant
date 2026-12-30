import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'page not found' }

export default function NotFound() {
  return (
    <main
      id="main-content"
      className="flex min-h-[100dvh] items-center justify-center bg-background px-4 py-6 text-foreground"
    >
      <div className="w-full max-w-[25.625rem] rounded-[24px] bg-popover p-6 text-popover-foreground shadow-lift sm:p-8">
        <p className="text-[0.8125rem] text-muted-foreground tabular-nums">404</p>
        <h1 className="mt-1 text-[1.75rem] font-semibold leading-[1.2] tracking-[-0.04em] text-foreground">
          page not found
        </h1>
        <p className="mt-2 text-[0.9375rem] leading-[1.5] text-muted-foreground">
          this page doesn’t exist.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-[3rem] w-full items-center justify-center rounded-[10px] bg-primary px-4 text-[0.9375rem] font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary/90"
        >
          go home
        </Link>
      </div>
    </main>
  )
}
