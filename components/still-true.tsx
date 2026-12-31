'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { answerTip } from '@/app/actions/tips'
import { field } from './settings/controls'
import { Busy } from './ui/pending'

const choice =
  'min-h-11 rounded-full bg-popover px-4 text-[.9375rem] font-medium shadow-lift transition-colors duration-150 hover:text-primary disabled:opacity-50'

export default function StillTrue({ id, claim }: { id: string; claim: string }) {
  const key = 'answer-still-true:' + id
  const [step, setStep] = useState<'ask' | 'write' | 'done'>('ask')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  const label = useId()
  useEffect(() => {
    try {
      if (localStorage.getItem(key)) setStep('done')
    } catch {}
  }, [key])
  useEffect(() => {
    if (step === 'write') box.current?.focus()
  }, [step])

  async function send(correction: string | null) {
    setBusy(true)
    setFailed(false)
    const result = await answerTip({ claim, correction }).catch(() => null)
    setBusy(false)
    if (!result?.ok) return setFailed(true)
    setStep('done')
    try {
      localStorage.setItem(key, '1')
    } catch {}
  }

  return (
    <section
      aria-labelledby={label}
      className="mt-1 max-w-[34rem] rounded-[20px] bg-secondary px-[1.125rem] py-4"
    >
      <h3 id={label} className="text-sm text-muted-foreground">
        is this still true?
      </h3>
      <p className="mt-0.5 leading-snug [overflow-wrap:anywhere]">{claim}</p>
      {step === 'write' && (
        <form
          className="mt-3"
          onSubmit={event => {
            event.preventDefault()
            void send(text.trim())
          }}
        >
          <textarea
            ref={box}
            aria-label="how is it now?"
            placeholder="how is it now?"
            rows={2}
            maxLength={600}
            value={text}
            className={field + ' block w-full resize-none'}
            onChange={event => setText(event.target.value)}
          />
          <div className="mt-3 flex min-h-11 items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground">
              {failed ? 'could not send. try again.' : 'shared without your name'}
            </span>
            <button className={choice} disabled={busy || text.trim().length < 3}>
              <Busy on={busy}>send</Busy>
            </button>
          </div>
        </form>
      )}
      {step === 'ask' && (
        <div className="mt-3 flex min-h-11 flex-wrap items-center gap-2">
          <button className={choice} disabled={busy} onClick={() => void send(null)}>
            <Busy on={busy}>still true</Busy>
          </button>
          <button className={choice} disabled={busy} onClick={() => setStep('write')}>
            it changed
          </button>
          {failed && (
            <span role="status" className="text-sm text-muted-foreground">
              could not send. try again.
            </span>
          )}
        </div>
      )}
      {step === 'done' && (
        <p role="status" className="mt-3 flex min-h-11 items-center text-[.9375rem] text-primary">
          thanks, that helps the next person who asks
        </p>
      )}
    </section>
  )
}
