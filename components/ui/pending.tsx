import type { ReactNode } from 'react'
import { Spinner } from '@/components/icons'
import { cn } from '@/lib/utils'

export function Busy({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span className="busy" data-on={on || undefined}>
      <span>{children}</span>
      <Spinner size={18} aria-hidden />
    </span>
  )
}

export function Bones({
  of,
  widths,
  className,
}: {
  of: string
  widths: readonly number[]
  className?: string
}) {
  return (
    <div role="status" className={cn('bones', className)}>
      <span className="sr-only">loading {of}</span>
      {widths.map((width, i) => (
        <span key={i} aria-hidden className="bone" style={{ width: width + '%' }} />
      ))}
    </div>
  )
}

export function Thinking({ children }: { children: ReactNode }) {
  return (
    <span role="status" className="thinking">
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
        <path d="M2.75 16.25V5L9 1.75 15.25 5v11.25M1 16.25h16" />
        <path d="M5.5 7h2.25v2.25H5.5z" />
        <path d="M10.25 7h2.25v2.25h-2.25z" />
        <path d="M10.25 11h2.25v2.25h-2.25z" />
        <path d="M5.5 11h2.25v2.25H5.5z" />
      </svg>
      <span className="shimmer">{children}</span>
    </span>
  )
}
