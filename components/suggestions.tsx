import type { Ref } from 'react'
import { cn } from '@/lib/utils'

export function Suggestions({
  items,
  onPick,
  className,
  ref,
}: {
  items: readonly string[]
  onPick: (text: string) => void
  className?: string
  ref?: Ref<HTMLDivElement>
}) {
  return (
    <div
      ref={ref}
      className={cn('suggestions', className)}
      role="group"
      aria-label="suggested questions"
    >
      {items.map((text, i) => (
        <button
          key={text}
          type="button"
          style={{ animationDelay: i * 45 + 'ms' }}
          onClick={() => onPick(text)}
        >
          {text}
        </button>
      ))}
    </div>
  )
}
