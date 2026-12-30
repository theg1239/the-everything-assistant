import { useMemo, useState } from 'react'
import { snapshotRows } from '@/lib/campus/snapshot'
import { Steady } from '@/components/ui/steady'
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
  const details = rows.length
    ? rows
        .map(row => [row.heading, row.title, ...row.details].filter(Boolean).join(' · '))
        .join('\n')
    : /[─│┌┬┼]|^.+\s+\|\s+.+$/m.test(result.summary)
      ? ''
      : result.summary
  const [tab, setTab] = useState(
    result.formatted_content ? 'insights' : details ? 'details' : 'raw'
  )
  const summary = details || result.formatted_content?.replace(/<[^>]+>/g, ' ').trim()
  function share() {
    onShare(((result.title ? result.title + ' · ' : '') + summary).slice(0, 2000))
  }
  return (
    <Sheet title={result.title || result.command} close={onClose}>
      <p className="text-sm text-muted-foreground">{timestamp(new Date(result.fetchedAt))}</p>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        {[
          ...(result.formatted_content ? ['insights'] : []),
          ...(details ? ['details'] : []),
          'raw',
        ].map(name => (
          <button
            className="min-h-11 border-b-2 border-transparent aria-pressed:border-primary aria-pressed:text-primary"
            key={name}
            aria-pressed={tab === name}
            onClick={() => setTab(name)}
          >
            {name}
          </button>
        ))}
        {summary && (
          <button className="ml-auto flex min-h-11 items-center gap-2" onClick={share}>
            <Share size={16} />
            share
          </button>
        )}
      </div>
      <Steady>
        {tab === 'insights' && result.formatted_content ? (
          <div tabIndex={0} className="overflow-x-auto">
            <SafeHtml
              className="prose prose-sm dark:prose-invert max-w-none"
              html={result.formatted_content}
            />
          </div>
        ) : tab === 'details' ? (
          rows.length ? (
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
          ) : (
            <p className="whitespace-pre-wrap">{details}</p>
          )
        ) : (
          <pre className="whitespace-pre-wrap text-sm">{JSON.stringify(result, null, 2)}</pre>
        )}
      </Steady>
    </Sheet>
  )
}
