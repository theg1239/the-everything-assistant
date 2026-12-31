'use client'

import dynamic from 'next/dynamic'
import { Suspense, type ComponentProps } from 'react'
import { PartBoundary } from './part-boundary'

const Markdown = dynamic(() => import('./optimized-markdown').then(mod => mod.OptimizedMarkdown))

let warmup: Promise<unknown> | undefined

export function warmChatMarkdown() {
  warmup ??= import('./optimized-markdown').catch(() => {
    warmup = undefined
  })
}

export function ChatMarkdown(props: ComponentProps<typeof Markdown>) {
  const plain = <div className="whitespace-pre-wrap break-words">{props.content}</div>
  const markdown = <Markdown {...props} />
  return (
    <PartBoundary fallback={plain}>
      {props.isAnimating ? <Suspense fallback={plain}>{markdown}</Suspense> : markdown}
    </PartBoundary>
  )
}
