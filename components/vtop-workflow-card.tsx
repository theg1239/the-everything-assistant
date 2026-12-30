'use client'

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Download, Paper, Search, X } from '@/components/icons'
import { usePdfDock } from '@/contexts/pdf-dock-context'
import { useVtopOutput } from '@/contexts/vtop-context'
import { taskCard, type StudentAction, type TaskCard } from '@/lib/vtop-contract'
import { formatBytes, type VtopOption, vtopStepSchema } from '@/lib/vtop-proxy'
import { pdfUrlForFrame, webUrl } from '@/lib/output-url'
import { asRecord, readString } from './narrow'
import { Steady } from './ui/steady'
import { PaperReader } from './artifacts/paper-reader'
import { VTOPCredentialsDialog } from './vtop-credentials-dialog'
import { focusRing, plain, primary, RequestForm, RequestPass, secondary } from './vtop-request'

const icon =
  'grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-foreground/[.08] hover:text-foreground ' +
  focusRing
type Send = (event: StudentAction) => void
type Body = { card: TaskCard; send: Send }

const Window = ({ children }: { children: ReactNode }) => (
  <div className="overflow-hidden">{children}</div>
)
const Tray = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-16 flex-wrap items-center gap-2 border-t border-foreground/[.07] px-4 py-2.5">
    {children}
  </div>
)

function Choices({ card, send }: Body) {
  const [query, search] = useState('')
  const [picked, set] = useState<string[]>([])
  const options = card.options ?? []
  const visible = options.filter(o =>
    [o.label, o.description, ...Object.values(o.values ?? {})]
      .join(' ')
      .toLowerCase()
      .includes(query.toLowerCase().trim())
  )
  const groups = new Map<string, VtopOption[]>()
  for (const option of visible) {
    const unit = option.values?.MODULE
    const group = unit ? 'module ' + unit.replace(/^module\s*/i, '') : ''
    groups.set(group, [...(groups.get(group) ?? []), option])
  }
  const all = !!visible.length && visible.every(o => picked.includes(o.id))
  return (
    <>
      <Window>
        {!!card.choices?.length && <Trail card={card} send={send} />}
        {options.length > 6 && (
          <label className="flex items-center gap-3 border-b border-foreground/[.07] px-5 text-muted-foreground">
            <Search size={18} className="shrink-0" />
            <input
              type="search"
              aria-label="search choices"
              placeholder="search"
              className="min-h-[3.25rem] w-full min-w-0 bg-transparent text-base text-foreground placeholder:text-muted-foreground focus:outline-none"
              value={query}
              onChange={e => search(e.target.value)}
            />
          </label>
        )}
        <Steady className="max-h-[min(50dvh,26rem)] overflow-y-auto overscroll-contain px-2 pb-2">
          {!visible.length && (
            <p role="status" className="px-3 py-4 text-[.9375rem] text-muted-foreground">
              no matches. try another name.
            </p>
          )}
          {Array.from(groups, ([title, items]) => (
            <fieldset key={title} className="min-w-0">
              {title && (
                <legend className="px-3 pb-1 pt-4 text-[.8125rem] text-muted-foreground">
                  {title}
                </legend>
              )}
              {items.map(o => {
                const selected = picked.includes(o.id)
                const detail = o.values?.DATE ?? o.description
                return (
                  <button
                    type="button"
                    key={o.id}
                    aria-pressed={card.multiple ? selected : undefined}
                    className="flex min-h-[3.25rem] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-[.9375rem] hover:bg-foreground/[.06] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                    onClick={() =>
                      card.multiple
                        ? set(selected ? picked.filter(id => id !== o.id) : [...picked, o.id])
                        : send({ action: 'select', ids: [o.id] })
                    }
                  >
                    {card.multiple && (
                      <span
                        aria-hidden
                        className={
                          'grid size-[1.375rem] shrink-0 place-items-center rounded-full ' +
                          (selected
                            ? 'bg-primary text-primary-foreground'
                            : 'shadow-[inset_0_0_0_1.5px_hsl(var(--muted-foreground)/.5)]')
                        }
                      >
                        {selected && <Check size={14} strokeWidth={2} />}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">{plain(o.label)}</span>
                    {detail && (
                      <span className="max-w-[45%] shrink-0 text-right text-[.8125rem] text-muted-foreground">
                        {plain(detail)}
                      </span>
                    )}
                  </button>
                )
              })}
            </fieldset>
          ))}
        </Steady>
      </Window>
      {card.multiple && (
        <Tray>
          <button
            className={secondary}
            type="button"
            disabled={!visible.length}
            onClick={() =>
              set(
                all
                  ? picked.filter(id => !visible.some(o => o.id === id))
                  : Array.from(new Set([...picked, ...visible.map(o => o.id)]))
              )
            }
          >
            {all ? 'clear' : 'select all'}
          </button>
          <button
            className={primary + ' ml-auto'}
            type="button"
            disabled={!picked.length}
            onClick={() => send({ action: 'select', ids: picked })}
          >
            get {picked.length || ''} {picked.length === 1 ? 'file' : 'files'}
          </button>
        </Tray>
      )}
    </>
  )
}

/** What has been picked so far. Each step can be reopened. */
function Trail({ card, send }: { card: TaskCard; send: Send }) {
  return (
    <div className="flex flex-wrap gap-1.5 px-4 pb-4">
      {card.choices?.map(c => (
        <button
          type="button"
          className={
            'inline-flex min-h-11 items-center gap-1.5 rounded-full bg-foreground/[.07] px-4 text-left text-sm hover:bg-foreground/[.11] ' +
            focusRing
          }
          key={c.field}
          onClick={() => send({ action: 'change', field: c.field })}
          aria-label={'change ' + c.field + ', ' + plain(c.label)}
        >
          {plain(c.label)}
          <ChevronDown size={14} className="shrink-0 text-muted-foreground" />
        </button>
      ))}
    </div>
  )
}

function Documents({ card, send }: { card: TaskCard; send: Send }) {
  const { addPdf, openByUrl } = usePdfDock()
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
      <PaperReader />
      {card.files?.map(file => {
        const href = webUrl(file.url)
        if (!href) return null
        const pdf = file.contentType === 'application/pdf' ? pdfUrlForFrame(href) : undefined
        return (
          <div
            className="flex items-center gap-3 border-t border-foreground/[.07] py-2 pl-4 pr-2"
            key={file.id}
          >
            <Paper size={30} strokeWidth={1.1} className="shrink-0" />
            <button
              type="button"
              className={
                'min-h-12 min-w-0 flex-1 rounded-lg text-left text-[.9375rem] ' + focusRing
              }
              onClick={() => {
                if (pdf) {
                  addPdf({ id: pdf, url: pdf, title: file.name })
                  openByUrl?.(pdf)
                } else window.open(href, '_blank', 'noopener,noreferrer')
              }}
            >
              {file.name}
              <small className="block text-[.8125rem] text-muted-foreground">
                {formatBytes(file.size)}
              </small>
            </button>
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
  const controller = useRef<AbortController | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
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
      } catch {
        /* Saved cards remain readable offline. */
      }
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
        // Working on a step moves the saved task one revision on.
        void fetch(path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            taskId: card.taskId,
            revision: card.revision + 1,
            event: { action: 'cancel' } satisfies StudentAction,
          }),
          keepalive: true,
        }).catch(() => {})
        const stopped = { ...card, status: 'cancelled' as const, message: 'stopped' }
        set(stopped)
        output?.(tool, callId, stopped)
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
  // These states show the whole request, so their message moves below it.
  const request =
    !!card.fields && ['review', 'submitted', 'unknown', 'checking', 'refused'].includes(card.status)
  // The saved row repeats the request. Only its state is new to the student.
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
  const head = (
    <div className="flex min-h-[3.75rem] items-center gap-3 py-2 pl-5 pr-2">
      {request ? (
        <p className="flex-1 text-sm text-muted-foreground">
          {card.command === 'nightslip' ? 'night slip' : plain(card.command)}
        </p>
      ) : (
        message('text-[.9375rem] font-medium')
      )}
      {card.status === 'select' && stop}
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
  const retry = card.errorKind !== 'unsupported_command' &&
    card.errorKind !== 'account_locked' &&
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
          'min-w-0 transition-opacity motion-reduce:transition-none ' +
          (progress && !request ? 'opacity-60' : '')
        }
      >
        {card.status === 'select' ? (
          <Choices key={card.revision} card={card} send={send} />
        ) : (
          <Window>
            {!!card.choices?.length && <Trail card={card} send={send} />}
            {card.status === 'form' && <RequestForm key={card.revision} card={card} send={send} />}
            {request && <RequestPass fields={card.fields!} />}
            {card.data && card.status !== 'submitted' && (
              <p className="max-h-72 overflow-auto whitespace-pre-wrap px-5 pb-5 text-[.9375rem] leading-relaxed">
                {card.data}
              </p>
            )}
            {!!card.files?.length && <Documents card={card} send={send} />}
          </Window>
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
      ) : progress && card.status !== 'select' ? (
        <Tray>
          <div className="ml-auto">{stop}</div>
        </Tray>
      ) : card.status === 'form' ? (
        <Tray>
          <button
            type="submit"
            form={'request-' + card.taskId}
            disabled={!!progress || !output}
            className={primary + ' ml-auto'}
          >
            review
          </button>
        </Tray>
      ) : card.status === 'link' ? (
        <Tray>
          <button type="button" className={primary + ' ml-auto'} onClick={() => open(true)}>
            link account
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
  if (parsed.success)
    return (
      <Task
        key={parsed.data.taskId}
        initial={parsed.data}
        tool={readString(raw?.toolName) ?? 'queryVTOP'}
        callId={readString(raw?.toolCallId) ?? ''}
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
