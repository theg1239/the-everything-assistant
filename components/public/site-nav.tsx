'use client'

import * as Dialog from '@radix-ui/react-dialog'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, type FocusEvent, type PointerEvent } from 'react'
import { Menu, X } from '@/components/icons'
import { cn } from '@/lib/utils'
import styles from './site-nav.module.css'
import { mainPages, sections } from './site-pages'

const iconButton =
  'grid size-11 shrink-0 place-items-center rounded-[14px] transition-colors duration-150 hover:bg-foreground/[.07]'

function Name({ to }: { to?: () => void }) {
  return (
    <Link
      href="/features"
      onClick={to}
      className="mr-auto inline-flex min-h-11 items-center whitespace-nowrap rounded-xl text-[min(1.0625rem,4.4vw)] font-light tracking-[-0.025em] lg:text-[1.1875rem]"
    >
      the everything assistant
    </Link>
  )
}

function OpenChat() {
  return (
    <Link
      href="/"
      className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-[14px] bg-primary px-4 text-[.9375rem] font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary/90"
    >
      open chat
    </Link>
  )
}

function MainPages({ path }: { path: string }) {
  const list = useRef<HTMLDivElement>(null)
  const [spot, setSpot] = useState<{ left: number; width: number } | null>(null)
  const current = () => list.current?.querySelector<HTMLElement>('[aria-current]') ?? null
  const rest = (link: HTMLElement | null) =>
    setSpot(link && { left: link.offsetLeft, width: link.offsetWidth })
  const follow = (event: PointerEvent | FocusEvent) => {
    const link = (event.target as HTMLElement).closest('a')
    if (link) rest(link)
  }
  useEffect(() => rest(current()), [path])
  return (
    <nav aria-label="pages" className="mr-2 hidden lg:block">
      <div
        ref={list}
        onPointerOver={follow}
        onFocus={follow}
        onPointerLeave={() => rest(current())}
        onBlur={() => rest(current())}
        className="relative flex"
      >
        <span
          aria-hidden
          data-on={spot ? '' : undefined}
          className={styles.spot}
          style={spot ? { width: spot.width, translate: spot.left + 'px 0' } : undefined}
        />
        {mainPages.map(([name, href]) => (
          <Link
            key={href}
            href={href}
            aria-current={path === href || path.startsWith(href + '/') ? 'page' : undefined}
            className="relative inline-flex min-h-11 items-center rounded-[14px] px-3.5 text-[.9375rem] text-muted-foreground transition-colors duration-150 hover:text-foreground aria-[current]:text-foreground"
          >
            {name}
          </Link>
        ))}
      </div>
    </nav>
  )
}

export function SiteHeader() {
  const path = usePathname()
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <header className={cn(styles.bar, 'sticky')}>
        <Name />
        <MainPages path={path} />
        <OpenChat />
        <Dialog.Trigger aria-label="all pages" className={iconButton}>
          <Menu size={22} aria-hidden />
        </Dialog.Trigger>
      </header>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.shade} />
        <Dialog.Content aria-describedby={undefined} className={styles.sheet}>
          <Dialog.Title className="sr-only">all pages</Dialog.Title>
          <div className={styles.row}>
            <Name to={close} />
            <OpenChat />
            <Dialog.Close aria-label="close" className={iconButton}>
              <X size={22} aria-hidden />
            </Dialog.Close>
          </div>
          <div className="grid gap-x-10 gap-y-8 px-1 pb-5 pt-4 sm:px-2 lg:grid-cols-[4fr_6fr_2fr] lg:pb-6 lg:pt-6">
            {sections.map(({ name, pages }, i) => (
              <nav key={name} aria-label={name}>
                <h2 className="sr-only">{name}</h2>
                <ul className={i === 1 ? 'columns-2 gap-6' : undefined}>
                  {pages.map(([label, href]) => (
                    <li key={href} className="break-inside-avoid">
                      <Link
                        href={href}
                        onClick={close}
                        aria-current={path === href ? 'page' : undefined}
                        className={cn(
                          'flex items-center font-light transition-colors duration-150 hover:text-primary aria-[current]:text-primary',
                          i
                            ? 'min-h-11 text-[1.0625rem] tracking-[-0.02em]'
                            : 'min-h-12 text-[1.625rem] leading-tight tracking-[-0.035em]'
                        )}
                      >
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
