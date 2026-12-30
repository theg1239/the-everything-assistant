'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'

export function Steady({ children, className }: { children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const outer = box.current!
    let width = 0
    let tallest = 0
    const watch = new ResizeObserver(([entry]) => {
      const size = entry!.borderBoxSize[0]!
      if (size.inlineSize !== width) tallest = 0
      width = size.inlineSize
      if (size.blockSize <= tallest) return
      tallest = size.blockSize
      outer.style.minHeight = `${tallest}px`
    })
    watch.observe(outer.firstElementChild!)
    return () => watch.disconnect()
  }, [])
  return (
    <div ref={box} className={className}>
      <div className="flow-root">{children}</div>
    </div>
  )
}
