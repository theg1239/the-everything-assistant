import { ChevronRight } from 'lucide-react'
import { webUrl } from '@/lib/output-url'

export type PaperRowProps = {
  title: string
  exam?: string
  year?: string | number
  slot?: string
  archive?: string
  link?: string
  onOpen?: () => void
}

export function PaperRow({ title, exam, year, slot, archive, link, onOpen }: PaperRowProps) {
  const href = webUrl(link)
  const className =
    '[container-type:inline-size] flex min-h-11 w-full items-center gap-[min(.75rem,12px)] py-3 text-left hover:text-primary'
  const label = [title, exam, year, slot && 'slot ' + slot, archive].filter(Boolean).join(', ')
  const content = (
    <>
      <svg
        width="34"
        height="43"
        viewBox="0 0 34 43"
        fill="none"
        className="shrink-0 text-primary [@container(max-width:11rem)]:hidden"
        aria-hidden
      >
        <path d="M0 4L30 0l4 39-30 4Z" fill="currentColor" opacity=".22" />
        <path d="M3 5h30v37H3z" fill="currentColor" opacity=".13" />
        <path
          d="M12 10h12M8 14h20M8 18h20M8 22h14M8 27h17M8 31h20M8 35h15"
          stroke="currentColor"
          className="text-muted-foreground"
        />
      </svg>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline gap-x-3 text-[.9375rem]">
          <strong className="font-semibold">{exam || title}</strong>
          {year && <span className="text-muted-foreground">{year}</span>}
          {slot && <span className="text-muted-foreground">slot {slot}</span>}
        </span>
        {archive && <span className="block text-[.8125rem] text-muted-foreground">{archive}</span>}
      </span>
      {(href || onOpen) && (
        <ChevronRight size={16} className="shrink-0 text-muted-foreground" aria-hidden />
      )}
    </>
  )
  if (onOpen)
    return (
      <button type="button" aria-label={label} className={className} onClick={onOpen}>
        {content}
      </button>
    )
  if (href)
    return (
      <a
        aria-label={label}
        className={className}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
      >
        {content}
      </a>
    )
  return <div className={className}>{content}</div>
}
