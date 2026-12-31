'use client'

import { useState } from 'react'
import * as Radix from '@radix-ui/react-select'
import { Check, ChevronDown } from '@/components/icons'
import { cn } from '@/lib/utils'

export type Option<T extends string | number = string> = { value: T; label: string }
type Group<T extends string | number> = { title: string; options: readonly Option<T>[] }
type Props<T extends string | number> = {
  label: string
  value: T
  options: readonly Option<T>[] | readonly Group<T>[]
  onChange: (value: T) => void
  disabled?: boolean
  align?: 'start' | 'end'
  className?: string
}

const isGroup = <T extends string | number>(item: Option<T> | Group<T>): item is Group<T> =>
  'options' in item
const keyOf = (value: string | number) => '=' + value

export function Select<T extends string | number>({
  label,
  value,
  options,
  onChange,
  disabled,
  align = 'start',
  className,
}: Props<T>) {
  const all: readonly Option<T>[] = options.flatMap(item => (isGroup(item) ? item.options : item))
  const items = (list: readonly Option<T>[]) =>
    list.map(option => (
      <Radix.Item
        key={option.value}
        value={keyOf(option.value)}
        className="flex min-h-11 cursor-pointer select-none items-center gap-6 rounded-xl px-3 text-[.9375rem] outline-none data-[highlighted]:bg-foreground/[.07]"
      >
        <Radix.ItemText>{option.label}</Radix.ItemText>
        <span className="ml-auto grid size-4 shrink-0 place-items-center text-primary">
          <Radix.ItemIndicator>
            <Check size={16} strokeWidth={2} />
          </Radix.ItemIndicator>
        </span>
      </Radix.Item>
    ))
  return (
    <Radix.Root
      value={keyOf(value)}
      disabled={disabled}
      onValueChange={key => {
        const next = all.find(option => keyOf(option.value) === key)
        if (next) onChange(next.value)
      }}
    >
      <Radix.Trigger
        aria-label={label}
        className={cn(
          'inline-flex min-h-11 min-w-0 max-w-full cursor-pointer items-center gap-1.5 rounded-xl text-left text-sm tabular-nums outline-none hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-default disabled:opacity-50',
          className
        )}
      >
        <span className="min-w-0 truncate">
          {all.find(option => option.value === value)?.label ?? 'choose'}
        </span>
        <ChevronDown size={15} className="shrink-0 text-muted-foreground" aria-hidden />
      </Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          position="popper"
          align={align}
          sideOffset={4}
          collisionPadding={12}
          className="menu z-[90] max-h-[min(22rem,var(--radix-select-content-available-height))] min-w-[max(9rem,var(--radix-select-trigger-width))] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl bg-popover text-popover-foreground shadow-lift ring-1 ring-foreground/10"
        >
          <Radix.Viewport className="p-1.5">
            {options.map(item =>
              isGroup(item) ? (
                <Radix.Group key={item.title}>
                  <Radix.Label className="px-3 pb-1 pt-3 text-[.8125rem] text-muted-foreground">
                    {item.title}
                  </Radix.Label>
                  {items(item.options)}
                </Radix.Group>
              ) : (
                items([item])
              )
            )}
          </Radix.Viewport>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  )
}

export function SelectField<T extends string | number>({
  name,
  start,
  className,
  ...rest
}: Omit<Props<T>, 'value' | 'onChange'> & { name: string; start: T }) {
  const [value, set] = useState(start)
  return (
    <>
      <input type="hidden" name={name} value={value} />
      <Select
        {...rest}
        value={value}
        onChange={set}
        className={cn('w-full justify-between', className)}
      />
    </>
  )
}
