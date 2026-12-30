import Link from 'next/link'
import type { ReactNode } from 'react'
import { CampusTower } from '@/components/campus-tower'

const pages = [
  ['past papers', '/features/past-papers'],
  ['mess menu', '/features/mess-menu'],
  ['calendar', '/features/vtop/calendar'],
  ['attendance', '/features/vtop/attendance'],
  ['grades', '/features/vtop/grades'],
  ['timetable', '/features/vtop/timetable'],
] as const

const more = [
  ['vtop', '/features/vtop'],
  ['features', '/features'],
  ['updates', '/updates'],
  ['terms', '/guidelines/terms'],
  ['privacy', '/guidelines/privacy'],
] as const

const link =
  'inline-flex min-h-11 items-center rounded-xl px-2.5 text-[.9375rem] text-muted-foreground transition-colors duration-150 hover:text-foreground'

/** The frame every page outside the chat shares: its pages above, the campus below. */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] flex-col overflow-x-clip bg-sidebar text-foreground">
      <header className="mx-auto flex w-full max-w-[76rem] items-center gap-1 px-5 py-3 sm:px-8">
        <Link
          href="/features"
          className="-ml-2.5 mr-auto inline-flex min-h-11 items-center whitespace-nowrap rounded-xl px-2.5 text-[1.0625rem] font-light tracking-[-0.025em]"
        >
          the everything assistant
        </Link>
        <nav aria-label="pages" className="hidden lg:flex">
          {pages.map(([name, href]) => (
            <Link key={href} href={href} className={link}>
              {name}
            </Link>
          ))}
        </nav>
        <Link
          href="/"
          className="ml-3 inline-flex min-h-11 items-center whitespace-nowrap rounded-xl bg-primary px-4 text-[.9375rem] font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary/90"
        >
          open chat
        </Link>
      </header>
      <main
        id="main-content"
        className="mx-auto w-full max-w-[76rem] flex-1 px-5 pb-20 pt-10 sm:px-8 lg:pt-16"
      >
        {children}
      </main>
      <footer className="relative">
        <nav
          aria-label="all pages"
          className="mx-auto flex max-w-[44rem] flex-wrap justify-center gap-x-2 px-5 pb-8"
        >
          {[...pages, ...more].map(([name, href]) => (
            <Link key={href} href={href} className={link}>
              {name}
            </Link>
          ))}
        </nav>
        <div aria-hidden className="pointer-events-none flex justify-center overflow-hidden">
          <CampusTower className="h-[min(17rem,40vw)] w-auto max-w-none shrink-0 max-sm:h-44" />
        </div>
      </footer>
    </div>
  )
}

export const publicTitle =
  'text-[clamp(2.5rem,6.2vw,4.5rem)] font-light leading-[1.02] tracking-[-0.045em] text-balance'
