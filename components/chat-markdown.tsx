'use client'

import dynamic from 'next/dynamic'
import { Suspense, type ComponentProps } from 'react'

const Markdown = dynamic(() => import('./optimized-markdown').then(mod => mod.OptimizedMarkdown))

export function ChatMarkdown(props: ComponentProps<typeof Markdown>) {
  if (!props.isAnimating) return <Markdown {...props} />

  return (
    <Suspense fallback={<div className="whitespace-pre-wrap break-words">{props.content}</div>}>
      <Markdown {...props} />
    </Suspense>
  )
}
