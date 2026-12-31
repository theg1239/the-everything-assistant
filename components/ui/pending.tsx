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
    <span role="status" className="shimmer">
      {children}
    </span>
  )
}
