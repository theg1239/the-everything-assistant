'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

const tabs = [
  ['/mgmt', 'overview'],
  ['/mgmt/switches', 'switches'],
  ['/mgmt/limits', 'limits'],
  ['/mgmt/models', 'models'],
  ['/mgmt/people', 'people'],
  ['/mgmt/tips', 'tips'],
  ['/mgmt/announcements', 'news'],
] as const

export function MgmtTabs() {
  const path = usePathname()
  const row = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = row.current
    const here = nav?.querySelector<HTMLElement>('[aria-current]')
    if (nav && here)
      nav.scrollTo({ left: here.offsetLeft - (nav.clientWidth - here.clientWidth) / 2 })
  }, [path])
  return (
    <nav
      ref={row}
      aria-label="control room"
      className="relative mx-auto flex w-full max-w-[54rem] shrink-0 overflow-x-auto px-3.5 [scrollbar-width:none] md:px-7"
    >
      {tabs.map(([href, name]) => (
        <Link
          key={href}
          href={href}
          aria-current={path === href ? 'page' : undefined}
          className="flex min-h-12 shrink-0 items-center px-1.5 md:px-3 text-[.9375rem] text-muted-foreground transition-colors duration-150 hover:text-foreground aria-[current]:text-primary"
        >
          {name}
        </Link>
      ))}
    </nav>
  )
}
