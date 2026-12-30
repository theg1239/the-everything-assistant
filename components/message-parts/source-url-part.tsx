'use client'

import { webUrl } from '@/lib/output-url'
import { memo } from 'react'
import { ExternalLink } from 'lucide-react'

interface SourceUrlPartProps {
  url: string
  title?: string
}

export const SourceUrlPart = memo(function SourceUrlPart({ url, title }: SourceUrlPartProps) {
  if (!webUrl(url)) return null
  let display = title
  if (!display) {
    try {
      display = new URL(url).hostname.replace(/^www\./, '')
    } catch {
      display = url
    }
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer noopener"
      className="flex min-h-11 items-center gap-2 text-foreground hover:underline [overflow-wrap:anywhere]"
    >
      <ExternalLink className="h-3 w-3" aria-hidden />
      <span className="min-w-0">{display}</span>
    </a>
  )
})
