import type { ReactNode } from 'react'
import { CampusTower } from '@/components/campus-tower'

export const doorButton =
  'inline-flex min-h-[3.25rem] items-center justify-center gap-2.5 rounded-[14px] px-[1.375rem] text-[1rem] font-medium transition-colors duration-150 disabled:opacity-60'

export function FrontDoor({
  title,
  links,
  children,
}: {
  title: string
  links?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="front-door relative flex min-h-[var(--app-height,100dvh)] flex-col overflow-hidden bg-sidebar text-foreground">
      <footer className="flex min-h-[3.25rem] justify-center gap-[1.375rem] px-4 pt-2 sm:justify-end sm:px-7 sm:pt-3.5">
        {links}
      </footer>
      <main
        id="main-content"
        className="relative z-10 flex flex-col items-center px-5 pt-[max(1.5rem,calc(var(--app-height,100dvh)*.13))]"
      >
        <h1 className="whitespace-nowrap text-center text-[clamp(1.5rem,7.75vw,3.75rem)] font-light leading-[1.15] tracking-[-0.03em]">
          {title}
        </h1>
        {children}
      </main>
      <div className="pointer-events-none absolute inset-0 [container-type:size]">
        <CampusTower className="absolute bottom-0 left-1/2 h-[min(46dvh,max(27.5vw,40dvh))] w-auto max-w-none -translate-x-1/2 max-md:h-[34dvh] [@container(max-height:600px)]:hidden" />
      </div>
    </div>
  )
}
