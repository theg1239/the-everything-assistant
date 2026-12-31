'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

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
  return (
    <nav
      aria-label="control room"
      className="mx-auto flex w-full max-w-[54rem] shrink-0 overflow-x-auto px-3.5 [scrollbar-width:none] md:px-7"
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
