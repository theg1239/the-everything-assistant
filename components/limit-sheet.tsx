import { Sheet } from '@/components/settings/controls'
import type { ChatErrorInfo } from '@/lib/chat-errors'

export type Limit = Extract<ChatErrorInfo, { kind: 'rate_limit' | 'paused' }>

function words(limit: Limit): [title: string, text: string] {
  if (limit.kind === 'paused')
    return ['your account is paused', 'you can still read your chats, but not send anything new.']
  if (limit.scope === 'model') return ['too busy right now', 'try again in a moment.']
  const reset = limit.resetTime === undefined ? null : new Date(limit.resetTime)
  if (!reset || Number.isNaN(+reset)) return ['that’s a lot of messages', 'try again in a moment.']
  const far = +reset - Date.now() > 20 * 3_600_000
  const time = reset
    .toLocaleString('en-IN', {
      weekday: far ? 'long' : undefined,
      hour: 'numeric',
      minute: '2-digit',
    })
    .toLowerCase()
  return ['that’s a lot of messages', `you can send again at ${time}.`]
}

export function LimitSheet({ limit, close }: { limit: Limit; close: () => void }) {
  const [title, text] = words(limit)
  return (
    <Sheet title={title} close={close}>
      <p>{text}</p>
    </Sheet>
  )
}
