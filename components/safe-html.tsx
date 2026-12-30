import { createElement } from 'react'
import { sanitizeHtml } from '@/lib/sanitize-html'

type SafeHtmlTag = 'div' | 'span' | 'section' | 'article' | 'p'

interface SafeHtmlProps {
  html: string | null | undefined
  className?: string
  as?: SafeHtmlTag
}

export function SafeHtml({ html, className, as = 'div' }: SafeHtmlProps) {
  return createElement(as, {
    className,
    dangerouslySetInnerHTML: { __html: sanitizeHtml(html) },
  })
}
