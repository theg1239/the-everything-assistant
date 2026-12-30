import { useState } from 'react'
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
  const [tab, setTab] = useState(
    result.formatted_content ? 'insights' : result.summary ? 'details' : 'raw'
  )
  function share() {
    const summary =
      result.summary ||
      result.formatted_content?.replace(/<[^>]+>/g, ' ').trim() ||
      JSON.stringify(result)
    onShare(((result.title ? result.title + ' · ' : '') + summary).slice(0, 2000))
  }
  return (
    <Sheet title={result.title || result.command} close={onClose}>
      <p className="text-sm text-muted-foreground">{timestamp(new Date(result.fetchedAt))}</p>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        {[
          ...(result.formatted_content ? ['insights'] : []),
          ...(result.summary ? ['details'] : []),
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
        <button className="ml-auto flex min-h-11 items-center gap-2" onClick={share}>
          <Share size={16} />
          share
        </button>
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
          <p className="whitespace-pre-wrap">{result.summary}</p>
        ) : (
          <pre className="whitespace-pre-wrap text-sm">{JSON.stringify(result, null, 2)}</pre>
        )}
      </Steady>
    </Sheet>
  )
}
