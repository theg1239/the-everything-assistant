import { useState, type FormEvent } from 'react'
import { ArrowUp, X } from '@/components/icons'

/** The sent message, opened up where it stands. What follows it fades, since sending replaces it. */
export function QuestionEditor({
  text,
  onSend,
  onClose,
}: {
  text: string
  onSend: (text: string) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState(text)
  function send(event?: FormEvent) {
    event?.preventDefault()
    const next = draft.trim()
    if (!next) return
    onClose()
    if (next !== text.trim()) onSend(next)
  }
  return (
    <form className="question-editor" onSubmit={send}>
      <button type="button" className="chat-icon" aria-label="cancel edit" onClick={onClose}>
        <X size={16} />
      </button>
      <div className="question-draft">
        {/* The copy gives the field its size, so it grows with the words like the message did. */}
        <span aria-hidden>{draft + ' '}</span>
        <textarea
          rows={1}
          autoFocus
          aria-label="edit question"
          value={draft}
          onChange={event => setDraft(event.target.value)}
          onFocus={event => event.target.setSelectionRange(draft.length, draft.length)}
          onKeyDown={event => {
            if (event.key === 'Escape') onClose()
            const touch = matchMedia('(pointer: coarse)').matches
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || touch)
              return
            send(event)
          }}
        />
        <button aria-label="send edited question" disabled={!draft.trim()}>
          <ArrowUp size={18} />
        </button>
      </div>
    </form>
  )
}
