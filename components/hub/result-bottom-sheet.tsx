import { useMemo } from 'react'
import { snapshotRows } from '@/lib/campus/snapshot'
import { Share } from '@/components/icons'
import { SafeHtml } from '@/components/safe-html'
import { Sheet } from '../settings/controls'
import type { PersonalHubSnapshot } from '@/types/hub'
import { timestamp } from './schedule'

export function ResultBottomSheet({
  result,
  onClose,
  onShare,
}: {
  result: PersonalHubSnapshot
  onClose: () => void
  onShare: (text: string) => void
}) {
  const rows = useMemo(() => snapshotRows(result), [result])
  const html = !rows.length && result.formatted_content
  const text = rows.length
    ? rows
        .map(row => [row.heading, row.title, ...row.details].filter(Boolean).join(' · '))
        .join('\n')
    : html
      ? html.replace(/<[^>]+>/g, ' ').trim()
      : result.summary
  return (
    <Sheet title={result.title || result.command} close={onClose}>
      <div className="flex items-center justify-between gap-4 text-sm">
        <p className="text-muted-foreground">{timestamp(new Date(result.fetchedAt))}</p>
        <button
          className="flex min-h-11 items-center gap-2"
          onClick={() =>
            onShare(((result.title ? result.title + ' · ' : '') + text).slice(0, 2000))
          }
        >
          <Share size={16} />
          share
        </button>
      </div>
      {rows.length ? (
        <ul className="divide-y divide-border">
          {rows.map(({ heading, title, details }, i) => (
            <li key={i} className="py-3">
              {heading && heading !== rows[i - 1]?.heading && (
                <h3 className="mb-2 font-semibold">{heading}</h3>
              )}
              <p className="font-medium">{title}</p>
              <p className="text-sm text-muted-foreground">{details.join(' · ')}</p>
            </li>
          ))}
        </ul>
      ) : html ? (
        <div tabIndex={0} className="overflow-x-auto">
          <SafeHtml className="prose prose-sm dark:prose-invert max-w-none" html={html} />
        </div>
      ) : /[─│┌┬┼]|^.+\s+\|\s+.+$/m.test(text) ? (
        <pre tabIndex={0} className="overflow-x-auto text-sm">
          {text}
        </pre>
      ) : (
        <p className="whitespace-pre-wrap">{text}</p>
      )}
    </Sheet>
  )
}
