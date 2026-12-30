import { ThumbsDown, ThumbsUp } from 'lucide-react'
import { useState } from 'react'
import { sendFeedback, undoLearned } from '@/app/actions/hub-pages'
import type { Learned } from '@/lib/campus/types'
import { iconButton } from '../settings/controls'

export function LearnedLine({ notes }: { notes: Learned[] }) {
  const [hidden, hide] = useState<string[]>([])
  const [vote, choose] = useState<'up' | 'down'>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function save(action: () => Promise<{ ok: boolean }>, done: () => void) {
    setBusy(true)
    setError(false)
    try {
      if (!(await action()).ok) throw new Error()
      done()
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <footer className="mt-9 flex flex-wrap items-start gap-x-4 border-t pt-3 text-sm text-muted-foreground">
      <div className="min-w-0 flex-[1_1_15rem]">
        {notes
          .filter(n => !hidden.includes(n.memoryId))
          .map(n => (
            <div key={n.memoryId} className="flex items-baseline gap-3">
              <span>
                {n.retired ? 'forgot' : 'learned'} · {n.text}
              </span>
              <button
                className="min-h-11 text-primary"
                disabled={busy}
                onClick={() =>
                  save(
                    () => undoLearned(n.memoryId),
                    () => hide(old => [...old, n.memoryId])
                  )
                }
              >
                undo
              </button>
            </div>
          ))}
        {error && <p role="alert">could not save. try again.</p>}
      </div>
      <div className="ml-auto flex">
        {(['up', 'down'] as const).map(v => {
          const Icon = v === 'up' ? ThumbsUp : ThumbsDown
          return (
            <button
              key={v}
              aria-label={v === 'up' ? 'helpful' : 'not helpful'}
              className={iconButton + ' aria-pressed:text-primary'}
              aria-pressed={vote === v}
              disabled={busy}
              onClick={() =>
                save(
                  () => sendFeedback(v),
                  () => choose(v)
                )
              }
            >
              <Icon size={16} />
            </button>
          )
        })}
      </div>
    </footer>
  )
}
