import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowUp, X } from '@/components/icons'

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
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const show = () => box.current?.scrollIntoView({ block: 'nearest' })
    show()
    const root = document.querySelector('.chat-scroll')
    if (!root) return
    const resized = new ResizeObserver(show)
    resized.observe(root)
    return () => resized.disconnect()
  }, [draft])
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
      <div ref={box} className="question-draft">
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
