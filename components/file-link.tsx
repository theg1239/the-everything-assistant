'use client'

import type { ComponentProps, ReactNode } from 'react'
import { usePdfDock } from '@/contexts/pdf-dock-context'
import { documentUrl, webUrl } from '@/lib/output-url'

export function FileLink({
  href,
  title,
  children,
  ...props
}: Omit<ComponentProps<'a'>, 'href' | 'title' | 'onClick'> & { href: string; title?: string }) {
  const { open } = usePdfDock()
  return (
    <a
      {...props}
      href={documentUrl(href) ?? webUrl(href)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        if (open({ url: href, title })) event.preventDefault()
      }}
    >
      {children}
    </a>
  )
}

export function OpenFile({
  file: { url, name, contentType },
  download = name,
  children,
  ...props
}: {
  file: { url: string; name: string; contentType?: string }
  download?: string
  className?: string
  children: ReactNode
}) {
  if (contentType === 'application/pdf')
    return (
      <FileLink {...props} href={url} title={name} aria-label={`open ${name}`}>
        {children}
      </FileLink>
    )
  const picture = contentType?.startsWith('image/')
  return (
    <a
      {...props}
      href={url}
      download={picture ? undefined : download}
      target={picture ? '_blank' : undefined}
      rel="noopener noreferrer"
      aria-label={`open ${name}`}
    >
      {children}
    </a>
  )
}
