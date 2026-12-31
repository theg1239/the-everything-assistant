import Link from 'next/link'
import type { ReactNode } from 'react'
import { Hero, sceneStyles, tintOf, type Place } from './public/scene'
import { SiteNav } from './public/site-nav'
import { sections } from './public/site-pages'

export function PublicShell({
  at,
  title,
  note,
  above,
  hero,
  children,
}: {
  at: Place
  title: string
  note?: ReactNode
  above?: ReactNode
  hero?: ReactNode
  children: ReactNode
}) {
  return (
    <div
      data-tint={tintOf(at)}
      className={
        'public-page flex min-h-[100dvh] flex-col overflow-x-clip text-foreground ' +
        sceneStyles.page
      }
    >
      <header className="mx-auto flex w-full max-w-[76rem] items-center gap-2 px-5 py-3 sm:px-8">
        <Link
          href="/features"
          className="-ml-2.5 mr-auto inline-flex min-h-11 items-center whitespace-nowrap rounded-xl px-2.5 text-[min(1.0625rem,4.4vw)] font-light tracking-[-0.025em]"
        >
          the everything assistant
        </Link>
        <SiteNav />
        <Link
          href="/"
          className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl bg-primary px-4 text-[.9375rem] font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary/90 lg:ml-2"
        >
          open chat
        </Link>
      </header>
      <main id="main-content" className="flex flex-1 flex-col">
        <Hero at={at} title={title} note={note} above={above}>
          {hero}
        </Hero>
        <div className="flex-1 bg-sidebar">
          <div className="mx-auto w-full max-w-[76rem] px-5 pb-24 pt-9 sm:px-8 lg:pt-14">
            {children}
          </div>
        </div>
      </main>
      <footer className="bg-sidebar">
        <div className="mx-auto grid max-w-[76rem] gap-x-10 gap-y-10 px-5 pb-[calc(3rem+env(safe-area-inset-bottom))] sm:px-8 md:grid-cols-[3fr_5fr_2fr]">
          {sections.map(({ name, pages }) => (
            <nav key={name} aria-label={name + ' index'}>
              <h2 className="mb-1.5 text-[1.25rem] font-light tracking-[-0.025em]">{name}</h2>
              <ul className="columns-2 gap-6 md:columns-1 md:[nav:nth-child(2)>&]:columns-2">
                {pages.map(([label, href]) => (
                  <li key={href} className="break-inside-avoid">
                    <Link
                      href={href}
                      prefetch={false}
                      className="inline-flex min-h-10 items-center text-[.9375rem] text-muted-foreground transition-colors duration-150 hover:text-foreground"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </footer>
    </div>
  )
}
