'use client'

import { useState } from 'react'
import { Check, ChevronDown, Search } from '@/components/icons'
import type { Choice, StudentAction } from '@/lib/vtop-contract'
import type { VtopOption } from '@/lib/vtop-schema'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { focusRing, plain, primary, secondary } from './vtop-request'

type Send = (event: StudentAction) => void

function Options({ choice, pick }: { choice: Choice; pick: (ids: string[]) => void }) {
  const { options = [], multiple, picked: before = [] } = choice
  const [query, search] = useState('')
  const [picked, set] = useState(before)
  const wanted = query.toLowerCase().trim()
  const visible = options.filter(o =>
    [o.label, o.description, ...Object.values(o.values ?? {})]
      .join(' ')
      .toLowerCase()
      .includes(wanted)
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
      {options.length > 6 && (
        <label className="flex shrink-0 items-center gap-3 px-4 text-muted-foreground">
          <Search size={17} className="shrink-0" />
          <input
            type="search"
            aria-label="search choices"
            placeholder="search"
            className="min-h-12 w-full min-w-0 bg-transparent text-base text-foreground placeholder:text-muted-foreground focus:outline-none"
            value={query}
            onChange={e => search(e.target.value)}
          />
        </label>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
        {!visible.length && (
          <p role="status" className="px-3 py-3 text-[.9375rem] text-muted-foreground">
            no matches
          </p>
        )}
        {Array.from(groups, ([title, items]) => (
          <fieldset key={title} className="min-w-0">
            {title && (
              <legend className="px-2.5 pb-1 pt-3 text-[.8125rem] text-muted-foreground">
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
                  aria-pressed={selected}
                  className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-[.9375rem] hover:bg-foreground/[.06] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                  onClick={() =>
                    multiple
                      ? set(selected ? picked.filter(id => id !== o.id) : [...picked, o.id])
                      : pick([o.id])
                  }
                >
                  <span className="min-w-0 flex-1">{plain(o.label)}</span>
                  {detail && (
                    <span className="max-w-[45%] shrink-0 text-right text-[.8125rem] text-muted-foreground">
                      {plain(detail)}
                    </span>
                  )}
                  <Check
                    size={17}
                    strokeWidth={2}
                    aria-hidden
                    className={'shrink-0 text-primary ' + (selected ? '' : 'opacity-0')}
                  />
                </button>
              )
            })}
          </fieldset>
        ))}
      </div>
      {multiple && (
        <div className="flex shrink-0 items-center justify-between gap-2 p-2.5 pt-1.5">
          <button
            className={secondary}
            type="button"
            disabled={!visible.length}
            onClick={() =>
              set(
                all
                  ? picked.filter(id => !visible.some(o => o.id === id))
                  : [...new Set([...picked, ...visible.map(o => o.id)])]
              )
            }
          >
            {all ? 'clear' : 'select all'}
          </button>
          <button
            className={primary}
            type="button"
            disabled={!picked.length}
            onClick={() => pick(picked)}
          >
            get {picked.length || ''} {picked.length === 1 ? 'file' : 'files'}
          </button>
        </div>
      )}
    </>
  )
}

const row =
  'flex min-h-[3.25rem] w-full min-w-0 items-center gap-5 border-t border-foreground/[.07] px-5 text-left text-[.9375rem] enabled:hover:bg-foreground/[.04] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary'
const names: Record<string, string> = { materials: 'files' }

export function Picker({
  choice,
  send,
  startOpen,
}: {
  choice: Choice
  send: Send
  startOpen?: boolean
}) {
  const [open, setOpen] = useState(!!startOpen)
  const { field, label, options, picked } = choice
  const name = names[field] ?? field.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
  const button = (
    <>
      <span className="shrink-0 text-muted-foreground">{name}</span>
      <span className={'ml-auto min-w-0 truncate ' + (label ? '' : 'text-primary')}>
        {label ? plain(label) : 'choose'}
      </span>
      <ChevronDown size={16} className="-ml-2.5 shrink-0 text-muted-foreground" aria-hidden />
    </>
  )
  if (label && options?.length === 1)
    return (
      <div className={row}>
        <span className="shrink-0 text-muted-foreground">{name}</span>
        <span className="ml-auto min-w-0 truncate">{plain(label)}</span>
      </div>
    )
  if (!options?.length)
    return (
      <button type="button" className={row} onClick={() => send({ action: 'change', field })}>
        {button}
      </button>
    )
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={row}>
          {button}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={12}
        aria-label={'choose ' + name}
        className={
          'z-[80] flex max-h-[min(24rem,var(--radix-popover-content-available-height))] w-[var(--radix-popover-trigger-width)] flex-col overflow-hidden rounded-2xl border-0 shadow-lift ring-1 ring-foreground/10 [overflow-wrap:anywhere] ' +
          focusRing
        }
        onOpenAutoFocus={event => {
          if (matchMedia('(pointer: coarse)').matches) event.preventDefault()
        }}
      >
        <Options
          choice={choice}
          pick={ids => {
            setOpen(false)
            if (ids.join() !== picked?.join()) send({ action: 'select', field, ids })
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
