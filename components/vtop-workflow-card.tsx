'use client'

import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from 'react'
import { Check, Download, Paper, X } from '@/components/icons'
import { useReplaced, useVtopOutput } from '@/contexts/vtop-context'
import { taskCard, type StudentAction, type TaskCard } from '@/lib/vtop-contract'
import { formatBytes, vtopStepSchema } from '@/lib/vtop-schema'
import { cardTitle } from '@/lib/activity'
import { webUrl } from '@/lib/output-url'
import { asRecord, readString } from './narrow'
import { Thinking } from './ui/pending'
import { OpenFile } from './file-link'
import { VTOPCredentialsDialog } from './vtop-credentials-dialog'
import { Picker } from './vtop-picker'
import { focusRing, plain, primary, RequestForm, RequestPass, secondary } from './vtop-request'

const icon =
  'grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-foreground/[.08] hover:text-foreground ' +
  focusRing
type Send = (event: StudentAction) => void

const line =
  'flex min-h-[3.25rem] items-center border-t border-foreground/[.07] px-5 text-[.9375rem]'
const Tray = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-16 flex-wrap items-center gap-2 border-t border-foreground/[.07] px-4 py-2.5">
    {children}
  </div>
)

function Lines({ text, ruled }: { text: string; ruled: boolean }) {
  const [all, setAll] = useState(false)
  const lines = text.split('\n')
  const rest = lines.length - 10
  const cut = !all && rest > 2
  return (
    <div className={'px-5 pb-5 ' + (ruled ? 'border-t border-foreground/[.07] pt-4' : '')}>
      <p className="whitespace-pre-wrap text-[.9375rem] leading-relaxed">
        {cut ? lines.slice(0, 10).join('\n') : text}
      </p>
      {cut && (
        <button type="button" className={secondary + ' mt-3'} onClick={() => setAll(true)}>
          show {rest} more
        </button>
      )}
    </div>
  )
}

function Pickers({ card, send, asked }: { card: TaskCard; send: Send; asked: boolean }) {
  const { choices = [], field, options, multiple, status } = card
  const open = status === 'select' && field ? { field, label: '', options, multiple } : undefined
  return (
    <>
      {choices.map(choice => (
        <Picker key={choice.field} choice={choice} send={send} />
      ))}
      {open && <Picker key={open.field} choice={open} send={send} startOpen={asked} />}
    </>
  )
}

function Documents({ card, send }: { card: TaskCard; send: Send }) {
  const [now, setNow] = useState(0)
  useEffect(() => setNow(Date.now()), [])
  if (card.files?.some(f => f.expiresAt && Date.parse(f.expiresAt) <= now))
    return (
      <button type="button" className={secondary} onClick={() => send({ action: 'resume' })}>
        get these files again
      </button>
    )
  return (
    <>
      {card.files?.map(file => {
        const href = webUrl(file.url)
        if (!href) return null
        return (
          <div
            className="flex items-center gap-3 border-t border-foreground/[.07] py-2 pl-4 pr-2"
            key={file.id}
          >
            <Paper size={30} strokeWidth={1.1} className="shrink-0" />
            <OpenFile
              file={{ ...file, url: href }}
              className={
                'grid min-h-12 min-w-0 flex-1 content-center rounded-lg text-left text-[.9375rem] ' +
                focusRing
              }
            >
              {file.name.replaceAll('_', ' ')}
              <small className="block text-[.8125rem] text-muted-foreground">
                {formatBytes(file.size)}
              </small>
            </OpenFile>
            <a
              href={href}
              download={file.name}
              aria-label={'download ' + file.name}
              className={icon}
            >
              <Download size={18} />
            </a>
          </div>
        )
      })}
    </>
  )
}

function Task({ initial, tool, callId }: { initial: TaskCard; tool: string; callId: string }) {
  const [local, set] = useState(initial)
  const card = initial.revision > local.revision ? initial : local
  const [progress, show] = useState('')
  const [error, fail] = useState('')
  const [link, open] = useState(false)
  const [sending, setSending] = useState(false)
  const [asked, ask] = useState(false)
  const controller = useRef<AbortController | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const form = useId()
  const output = useVtopOutput()
  const path = '/api/vtop/tasks'
  const enabled = !!output
  const publish = useEffectEvent((next: TaskCard) => output?.(tool, callId, next))
  useEffect(() => {
    if (
      !enabled ||
      progress ||
      ['submitted', 'refused', 'cancelled', 'completed'].includes(card.status)
    )
      return
    const abort = new AbortController()
    const pending = ['working', 'checking'].includes(card.status)
    let checks = 0
    async function refresh() {
      try {
        const response = await fetch(path + '?id=' + card.taskId, { signal: abort.signal })
        if (response.status === 404) {
          fail('this request expired. ask again.')
          return
        }
        const next = taskCard.parse(await response.json())
        if (abort.signal.aborted) return
        if (next.revision > card.revision) {
          set(next)
          publish(next)
        } else if (pending && !abort.signal.aborted && ++checks < 40)
          timer = setTimeout(refresh, 3000)
      } catch {}
    }
    let timer = setTimeout(refresh, pending ? 2000 : 0)
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
  }, [card.taskId, card.revision, card.status, progress, enabled])
  async function send(event: StudentAction) {
    if (controller.current) return
    const abort = new AbortController()
    controller.current = abort
    setSending(event.action === 'submit')
    ask(event.action === 'select' || event.action === 'change')
    fail('')
    show(event.action === 'submit' ? 'sending your request' : 'opening vtop')
    try {
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId: card.taskId, revision: card.revision, event }),
        signal: abort.signal,
      })
      const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader()
      if (!response.ok || !reader) throw Error()
      let buffer = ''
      for (;;) {
        const { value, done } = await reader.read()
        if (done) throw Error()
        const lines = (buffer + value).split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          const data = JSON.parse(line)
          if (data.message) {
            show(plain(data.message))
            continue
          }
          abort.signal.throwIfAborted()
          const next = taskCard.parse(data.card)
          set(next)
          output?.(tool, callId, next)
          requestAnimationFrame(() => title.current?.focus())
          return
        }
      }
    } catch {
      if (abort.signal.aborted) {
        const event: StudentAction = { action: 'cancel' }
        const back = await fetch(path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ taskId: card.taskId, revision: card.revision + 1, event }),
          keepalive: true,
        })
          .then(async response => taskCard.parse(JSON.parse(await response.text()).card))
          .catch(() => ({ ...card, status: 'cancelled' as const, message: 'stopped' }))
        set(back)
        output?.(tool, callId, back)
        return
      }
      if (event.action === 'submit') set({ ...card, status: 'checking', message: 'checking vtop' })
      fail(
        event.action === 'submit'
          ? 'couldn’t verify submission. check vtop before applying again.'
          : 'couldn’t load this step. try again.'
      )
    } finally {
      controller.current = null
      setSending(false)
      show('')
    }
  }
  const active = ['form', 'select', 'review', 'link', 'error'].includes(card.status)
  const request =
    !!card.fields && ['review', 'submitted', 'unknown', 'checking', 'refused'].includes(card.status)
  const state =
    card.status === 'submitted' &&
    card.data?.split(' · ').find(cell => /^(pending|approved|registered)/i.test(cell))
  const message = (className: string) => (
    <h3
      ref={title}
      tabIndex={-1}
      role="status"
      className={'min-w-0 flex-1 text-balance outline-none ' + className}
    >
      {progress || [plain(card.message), state && state.toLowerCase()].filter(Boolean).join(' · ')}
    </h3>
  )
  const stop = progress && !sending && (
    <button type="button" className={secondary} onClick={() => controller.current?.abort()}>
      stop
    </button>
  )
  const lookup =
    !card.fields && (['select', 'completed'].includes(card.status) || !!card.choices?.length)
  const head = (
    <div className="flex min-h-[3.75rem] items-center gap-3 py-2 pl-5 pr-2">
      {request ? (
        <p className="flex-1 text-sm text-muted-foreground">
          {card.command === 'nightslip' ? 'night slip' : plain(card.command)}
        </p>
      ) : lookup ? (
        <h3
          ref={title}
          tabIndex={-1}
          className="min-w-0 flex-1 text-[1.3125rem] font-semibold leading-tight tracking-tight outline-none"
        >
          {cardTitle(tool, card.command) ?? plain(card.command)}
        </h3>
      ) : (
        message('text-[.9375rem] font-medium')
      )}
      {lookup && stop}
      {active && !progress && (
        <button
          type="button"
          aria-label="cancel"
          title="cancel"
          disabled={!output}
          className={icon}
          onClick={() => send({ action: 'cancel' })}
        >
          <X size={18} />
        </button>
      )}
    </div>
  )
  const retry = !['unsupported_command', 'account_locked'].includes(card.errorKind ?? '') &&
    ['error', 'unknown', 'checking', 'working'].includes(card.status) &&
    !progress && (
      <button
        type="button"
        className={secondary + ' ml-auto'}
        onClick={() => send({ action: 'resume' })}
      >
        {['checking', 'unknown'].includes(card.status) ? 'check status' : 'try again'}
      </button>
    )
  return (
    <section className="min-w-0 [overflow-wrap:anywhere]">
      {head}
      <fieldset
        disabled={!!progress || !output}
        className={
          'min-w-0 overflow-hidden transition-opacity motion-reduce:transition-none ' +
          (progress && !request && !lookup ? 'opacity-60' : '')
        }
      >
        {lookup && <Pickers key={card.revision} card={card} send={send} asked={asked} />}
        {lookup && progress ? (
          <p className={line}>
            <Thinking>{progress}</Thinking>
          </p>
        ) : (
          <>
            {lookup && !['select', 'completed'].includes(card.status) && (
              <p role="status" className={line}>
                {plain(card.message)}
              </p>
            )}
            {card.status === 'form' && (
              <RequestForm key={card.revision} id={form} card={card} send={send} />
            )}
            {request && <RequestPass fields={card.fields!} />}
            {card.data && !request && <Lines text={card.data} ruled={!!card.choices?.length} />}
            {!!card.files?.length && <Documents card={card} send={send} />}
          </>
        )}
      </fieldset>
      {error && (
        <p role="alert" className="px-3.5 pb-1 pt-3 text-[.9375rem] text-destructive">
          {error}
        </p>
      )}
      {request ? (
        <Tray>
          {card.status === 'submitted' && !progress && (
            <span className="ml-1 grid size-7 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
              <Check size={17} strokeWidth={2} />
            </span>
          )}
          {message(card.status === 'review' && !progress ? 'sr-only' : 'py-2 pl-2 text-[.9375rem]')}
          {stop}
          {retry}
          {card.status === 'review' && !progress && (
            <>
              <button
                type="button"
                disabled={!output}
                className={secondary}
                onClick={() => send({ action: 'edit' })}
              >
                edit
              </button>
              <button
                type="button"
                disabled={!output}
                className={primary + ' ml-auto'}
                onClick={() => send({ action: 'submit' })}
              >
                {card.command === 'facility' ? 'register' : 'send request'}
              </button>
            </>
          )}
        </Tray>
      ) : progress && !lookup ? (
        <Tray>
          <div className="ml-auto">{stop}</div>
        </Tray>
      ) : card.status === 'form' ? (
        <Tray>
          <button
            type="submit"
            form={form}
            disabled={!!progress || !output}
            onMouseDown={event => event.preventDefault()}
            className={primary + ' ml-auto'}
          >
            review
          </button>
        </Tray>
      ) : card.status === 'link' ? (
        <Tray>
          <button type="button" className={primary + ' ml-auto'} onClick={() => open(true)}>
            link VTOP
          </button>
        </Tray>
      ) : (
        retry && <Tray>{retry}</Tray>
      )}
      {link && (
        <VTOPCredentialsDialog
          isOpen
          onClose={() => open(false)}
          onSubmit={() => {
            open(false)
            send({ action: 'resume' })
          }}
        />
      )}
    </section>
  )
}

export function VTOPWorkflowCard({ data }: { data: unknown }) {
  const raw = asRecord(data)
  const parsed = taskCard.safeParse(data)
  const callId = readString(raw?.toolCallId) ?? ''
  const replaced = useReplaced(parsed.data?.taskId ?? '', callId)
  if (parsed.success && replaced)
    return <p className="px-5 py-4 text-sm text-muted-foreground">continued below</p>
  if (parsed.success)
    return (
      <Task
        key={parsed.data.taskId}
        initial={parsed.data}
        tool={readString(raw?.toolName) ?? 'queryVTOP'}
        callId={callId}
      />
    )
  const old = vtopStepSchema.safeParse(raw?.step)
  return (
    <div className="space-y-2 p-6 text-[.9375rem]">
      {old.success && (
        <>
          <p>{plain(old.data.label)}</p>
          {old.data.options?.map(o => (
            <p key={o.id}>{plain(o.label)}</p>
          ))}
        </>
      )}
      <p className="text-muted-foreground">
        {raw?.status === 'cancelled' ? 'cancelled' : 'this step expired. ask again to continue.'}
      </p>
    </div>
  )
}
