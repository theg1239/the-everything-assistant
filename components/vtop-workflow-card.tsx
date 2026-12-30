'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Download, FileText, Search } from 'lucide-react'
import { usePdfDock } from '@/contexts/pdf-dock-context'
import { useVtopOutput } from '@/contexts/vtop-context'
import { taskCard, type StudentAction, type TaskCard } from '@/lib/vtop-contract'
import { formatBytes, type VtopOption, vtopStepSchema } from '@/lib/vtop-proxy'
import { pdfUrlForFrame, webUrl } from '@/lib/output-url'
import { asRecord, readString } from './narrow'
import { PaperReader } from './artifacts/paper-reader'
import { VTOPCredentialsDialog } from './vtop-credentials-dialog'

const control =
  'min-h-11 min-w-11 rounded-xl px-3 text-sm font-medium text-primary hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2'
const primary =
  'min-h-11 min-w-11 rounded-xl px-4 text-sm font-medium bg-primary text-primary-foreground disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2'
const input =
  'block min-h-11 w-full min-w-0 rounded-xl bg-well px-3 text-base text-foreground shadow-press focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2'
const plain = (s: string) => s.replace(/\s*[—–]\s*/g, ' · ').toLowerCase()
type Send = (event: StudentAction) => void

function Choices({ card, send }: { card: TaskCard; send: Send }) {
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
    const module = option.values?.MODULE
    const group = module ? 'module ' + module.replace(/^module\s*/i, '') : ''
    groups.set(group, [...(groups.get(group) ?? []), option])
  }
  return (
    <>
      {options.length > 6 && (
        <label className="relative block">
          <Search aria-hidden size={17} className="absolute left-3 top-3.5 text-muted-foreground" />
          <input
            type="search"
            aria-label="search choices"
            placeholder="search"
            className={input + ' pl-10'}
            value={query}
            onChange={e => search(e.target.value)}
          />
        </label>
      )}
      <div className="max-h-[min(46dvh,25rem)] overflow-y-auto overscroll-contain">
        {!visible.length && (
          <p role="status" className="py-3 text-muted-foreground">
            no matches. try another name.
          </p>
        )}
        {Array.from(groups, ([title, items]) => (
          <fieldset key={title} className="min-w-0">
            {title && (
              <legend className="pt-4 pb-1 font-medium text-muted-foreground">{title}</legend>
            )}
            {items.map(o => {
              const selected = picked.includes(o.id)
              const detail = o.values?.DATE ?? o.description
              return (
                <button
                  type="button"
                  key={o.id}
                  aria-pressed={card.multiple ? selected : undefined}
                  className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary aria-pressed:bg-secondary"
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
                        'grid size-5 shrink-0 place-items-center rounded-md border ' +
                        (selected
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-muted-foreground')
                      }
                    >
                      {selected && <Check size={15} />}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    {plain(o.label)}
                    {detail && (
                      <small className="block text-[13px] text-muted-foreground">
                        {plain(detail)}
                      </small>
                    )}
                  </span>
                </button>
              )
            })}
          </fieldset>
        ))}
      </div>
      {card.multiple && (
        <div className="flex flex-wrap items-center justify-between gap-1 pt-2">
          <button
            type="button"
            className={control}
            disabled={!visible.length}
            onClick={() =>
              set(
                visible.every(o => picked.includes(o.id))
                  ? picked.filter(id => !visible.some(o => o.id === id))
                  : Array.from(new Set([...picked, ...visible.map(o => o.id)]))
              )
            }
          >
            {visible.length && visible.every(o => picked.includes(o.id)) ? 'clear' : 'select all'}
          </button>
          <button
            className={primary}
            type="button"
            disabled={!picked.length}
            onClick={() => send({ action: 'select', ids: picked })}
          >
            get {picked.length || ''} {picked.length === 1 ? 'file' : 'files'}
          </button>
        </div>
      )}
    </>
  )
}

function RequestForm({ card, send }: { card: TaskCard; send: Send }) {
  const fields = card.fields ?? []
  const values = (form: HTMLFormElement) =>
    Object.fromEntries(fields.map(({ name }) => [name, String(new FormData(form).get(name) ?? '')]))
  return (
    <form
      className="grid grid-cols-2 gap-3"
      onSubmit={e => {
        e.preventDefault()
        send({ action: 'review', fields: values(e.currentTarget) })
      }}
    >
      {fields.map(f => (
        <label
          key={f.name}
          className={
            'min-w-0 space-y-1 text-muted-foreground ' +
            (f.type === 'time' || f.type === 'date' ? '' : 'col-span-2')
          }
        >
          <span>{f.label}</span>
          {f.type === 'select' ? (
            <select
              className={input}
              name={f.name}
              defaultValue={f.value}
              required
              disabled={!f.options?.length}
              onChange={e => {
                if (
                  card.command === 'nightslip' &&
                  ['costCentreId', 'roomTypeId', 'buildingId', 'eventId', 'fromTime'].includes(
                    f.name
                  ) &&
                  e.target.form
                )
                  send({ action: 'update', fields: values(e.target.form) })
              }}
            >
              <option value="">choose {f.label}</option>
              {f.options?.map(o => (
                <option key={o.id} value={o.id}>
                  {plain(o.label)}
                  {o.description ? ' · ' + plain(o.description) : ''}
                </option>
              ))}
            </select>
          ) : (
            <input
              required
              name={f.name}
              type={f.type}
              defaultValue={f.value}
              maxLength={['reason', 'details'].includes(f.name) ? 500 : 150}
              className={input}
            />
          )}
        </label>
      ))}
      <button type="submit" className={primary + ' col-span-2 mt-1'}>
        review request
      </button>
    </form>
  )
}

function Documents({ card, send }: { card: TaskCard; send: Send }) {
  const { addPdf, openByUrl } = usePdfDock()
  const [now, setNow] = useState(0)
  useEffect(() => setNow(Date.now()), [])
  if (card.files?.some(f => f.expiresAt && Date.parse(f.expiresAt) <= now))
    return (
      <button type="button" className={control} onClick={() => send({ action: 'resume' })}>
        files expired. fetch again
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
          <div className="flex items-center gap-2" key={file.id}>
            <FileText size={18} aria-hidden className="shrink-0 text-muted-foreground" />
            <button
              type="button"
              className="min-h-11 min-w-0 flex-1 py-1 text-left text-primary"
              onClick={() => {
                if (pdf) {
                  addPdf({ id: pdf, url: pdf, title: file.name })
                  openByUrl?.(pdf)
                } else window.open(href, '_blank', 'noopener,noreferrer')
              }}
            >
              {file.name}
              <small className="block text-muted-foreground">{formatBytes(file.size)}</small>
            </button>
            <a
              href={href}
              download={file.name}
              aria-label={'download ' + file.name}
              className={control + ' grid place-items-center'}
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
  const [card, set] = useState(initial)
  const [progress, show] = useState('')
  const [error, fail] = useState('')
  const [link, open] = useState(false)
  const [sending, setSending] = useState(false)
  const controller = useRef<AbortController | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const output = useVtopOutput()
  const path = '/api/vtop/tasks'
  useEffect(() => {
    set(current => (initial.revision > current.revision ? initial : current))
  }, [initial.revision])
  useEffect(() => {
    if (!output || ['submitted', 'refused', 'cancelled'].includes(card.status)) return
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
        if (next.revision > card.revision) {
          set(next)
          output?.(tool, callId, next)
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
  }, [card.taskId, card.revision, card.status])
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
          const next = taskCard.parse(data.card)
          set(next)
          output?.(tool, callId, next)
          requestAnimationFrame(() => title.current?.focus())
          return
        }
      }
    } catch {
      if (event.action === 'submit') set({ ...card, status: 'checking', message: 'checking vtop' })
      fail(
        abort.signal.aborted
          ? 'stopped'
          : event.action === 'submit'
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
  return (
    <section className="min-w-0 space-y-3 p-4 text-sm [overflow-wrap:anywhere]">
      <h3
        ref={title}
        tabIndex={-1}
        role="status"
        className="text-lg font-medium leading-snug outline-none"
      >
        {progress || card.message}
      </h3>
      {error && (
        <p role="alert" className="text-muted-foreground">
          {error}
        </p>
      )}
      <fieldset disabled={!!progress || !output} className="min-w-0 space-y-2">
        {!!card.choices?.length && (
          <div className="flex flex-wrap">
            {card.choices.map(c => (
              <button
                className={control + ' inline-flex items-center gap-1 text-left'}
                key={c.field}
                onClick={() => send({ action: 'change', field: c.field })}
                aria-label={'change ' + c.field + ', ' + plain(c.label)}
              >
                {plain(c.label)}
                <ChevronDown size={14} aria-hidden />
              </button>
            ))}
          </div>
        )}
        {card.status === 'select' && <Choices key={card.revision} card={card} send={send} />}
        {card.status === 'form' && <RequestForm key={card.revision} card={card} send={send} />}
        {card.fields &&
          ['review', 'submitted', 'unknown', 'checking', 'refused'].includes(card.status) && (
            <dl className="space-y-2">
              {card.fields.map(field => {
                const option = field.options?.find(o => o.id === field.value)
                return (
                  <div key={field.name} className="grid grid-cols-[minmax(5rem,36%)_1fr] gap-3">
                    <dt className="text-muted-foreground">{field.label}</dt>
                    <dd>
                      {option
                        ? plain(
                            option.label + (option.description ? ' · ' + option.description : '')
                          )
                        : field.value}
                    </dd>
                  </div>
                )
              })}
            </dl>
          )}
        {card.data && (
          <p className="max-h-64 overflow-auto whitespace-pre-wrap text-sm">{card.data}</p>
        )}
        {!!card.files?.length && <Documents card={card} send={send} />}
        <div className="flex flex-wrap items-center gap-1">
          {card.status === 'review' && (
            <>
              <button className={primary} onClick={() => send({ action: 'submit' })}>
                confirm and submit
              </button>
              <button className={control} onClick={() => send({ action: 'edit' })}>
                edit
              </button>
            </>
          )}
          {card.status === 'link' && (
            <button className={primary} onClick={() => open(true)}>
              link account
            </button>
          )}
          {['error', 'unknown', 'checking', 'working'].includes(card.status) && (
            <button className={control} onClick={() => send({ action: 'resume' })}>
              {['checking', 'unknown'].includes(card.status) ? 'check status' : 'try again'}
            </button>
          )}
          {active && (
            <button
              className={control + ' text-muted-foreground'}
              onClick={() => send({ action: 'cancel' })}
            >
              cancel
            </button>
          )}
        </div>
      </fieldset>
      {progress && !sending && (
        <button className={control} onClick={() => controller.current?.abort()}>
          stop
        </button>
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
    <div className="space-y-2 p-4 text-sm">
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
