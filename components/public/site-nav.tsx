'use client'

import * as Dialog from '@radix-ui/react-dialog'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { Menu, X } from '@/components/icons'
import { cn } from '@/lib/utils'
import { mainPages, sections } from './site-pages'

const quick =
  'inline-flex min-h-11 items-center rounded-xl px-3 text-[.9375rem] transition-colors duration-150'

export function SiteNav() {
  const path = usePathname()
  const [open, setOpen] = useState(false)
  const here = (href: string) =>
    path === href || (href !== '/features' && path.startsWith(href + '/'))
  return (
    <>
      <nav aria-label="pages" className="hidden lg:flex">
        {mainPages.map(([name, href]) => (
          <Link
            key={href}
            href={href}
            aria-current={here(href) ? 'page' : undefined}
            className={cn(
              quick,
              here(href)
                ? 'bg-foreground/[.09] text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {name}
          </Link>
        ))}
      </nav>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger
          aria-label="all pages"
          className="order-last -mr-2.5 grid size-11 place-items-center rounded-xl text-foreground transition-colors duration-150 hover:bg-foreground/[.09] lg:hidden"
        >
          <Menu size={22} aria-hidden />
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed animate-[appear_160ms_ease-out] motion-reduce:animate-none inset-0 z-50 overflow-y-auto overscroll-contain bg-sidebar px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-3 text-foreground"
          >
            <div className="flex items-center justify-between">
              <Dialog.Title className="text-[min(1.0625rem,4.7vw)] font-light tracking-[-0.025em]">
                the everything assistant
              </Dialog.Title>
              <Dialog.Close
                aria-label="close"
                className="-mr-2.5 grid size-11 place-items-center rounded-xl"
              >
                <X size={22} aria-hidden />
              </Dialog.Close>
            </div>
            {sections.map(({ name, pages }, i) => (
              <nav key={name} aria-label={name} className={i ? 'mt-9' : 'mt-6'}>
                <ul>
                  {pages.map(([label, href]) => (
                    <li key={href}>
                      <Link
                        href={href}
                        onClick={() => setOpen(false)}
                        aria-current={path === href ? 'page' : undefined}
                        className={cn(
                          'flex items-center font-light tracking-[-0.03em]',
                          i
                            ? 'min-h-11 text-[1.0625rem] text-muted-foreground'
                            : 'min-h-[3.25rem] text-[1.75rem]',
                          path === href && 'text-primary'
                        )}
                      >
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  )
}
