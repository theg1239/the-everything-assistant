import * as Dialog from '@radix-ui/react-dialog'
import * as Switch from '@radix-ui/react-switch'
import { ArrowLeft, X } from '@/components/icons'
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { approach } from '@/lib/motion'
import { Busy } from '@/components/ui/pending'

export const row =
  'flex w-full min-h-[3.5rem] items-center gap-3 py-2 text-left font-medium max-[760px]:min-h-[3.75rem]'
export const field =
  'min-w-0 max-w-full rounded-[10px] bg-well dark:md:bg-background px-3 py-2 shadow-press text-base'
export const iconButton =
  'grid size-[2.75rem] shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-secondary hover:text-foreground'
export const primary =
  'rounded-xl bg-primary text-primary-foreground min-h-[2.75rem] px-4 text-sm font-medium disabled:opacity-40'

export function useLayerHistory(depth: number, back: () => void, nested = false) {
  const base = useRef(nested ? (history.state?.spaceDepth ?? 0) : 0)
  const level = useRef(0)
  const dismiss = useEffectEvent(back)
  useEffect(() => {
    if (!nested && history.state?.spaceDepth)
      history.replaceState({ ...history.state, spaceDepth: 0 }, '')
    function pop() {
      if (level.current + base.current > (history.state?.spaceDepth ?? 0)) {
        level.current--
        dismiss()
      }
    }
    window.addEventListener('popstate', pop)
    return () => {
      window.removeEventListener('popstate', pop)
      if (level.current && history.state?.spaceDepth === level.current + base.current)
        history.go(-level.current)
      level.current = 0
    }
  }, [nested])
  useEffect(() => {
    let active = true
    queueMicrotask(() => {
      if (!active) return
      if (depth < level.current) history.go(depth - level.current)
      for (let i = level.current + 1; i <= depth; i++)
        history.pushState({ ...history.state, spaceDepth: base.current + i }, '')
      level.current = depth
    })
    return () => {
      active = false
    }
  }, [depth])
}

export function Toggle({
  label,
  note,
  checked,
  disabled,
  onChange,
}: {
  label: string
  note?: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <Switch.Root
      className={row + ' group justify-between disabled:opacity-60'}
      checked={checked}
      disabled={disabled}
      onCheckedChange={onChange}
    >
      <span>
        {label}
        {note && <span className="block text-sm text-muted-foreground">{note}</span>}
      </span>
      <span className="flex h-[1.4375rem] w-[2.375rem] shrink-0 items-center rounded-full border border-muted-foreground bg-muted-foreground/20 p-[3px] group-data-[state=checked]:border-primary group-data-[state=checked]:bg-primary">
        <Switch.Thumb className="size-[.9375rem] rounded-full bg-muted-foreground motion-safe:transition-transform data-[state=checked]:translate-x-[15px] data-[state=checked]:bg-primary-foreground" />
      </span>
    </Switch.Root>
  )
}

export function Entry({
  id,
  children,
  onClick,
  danger = false,
  disabled = false,
}: {
  id?: string
  children: ReactNode
  onClick: () => void
  danger?: boolean
  disabled?: boolean
}) {
  return (
    <button
      id={id}
      className={
        row +
        ' transition-colors disabled:opacity-60 ' +
        (danger
          ? 'text-destructive hover:underline underline-offset-4'
          : 'hover:text-primary active:text-primary')
      }
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  )
}

export function Sheet({
  title,
  art,
  cover,
  children,
  close,
  back,
  pinned = false,
}: {
  title: string
  cover?: ReactNode
  art?: ReactNode
  children: ReactNode
  close: () => void
  back?: () => void
  pinned?: boolean
}) {
  const opener = useRef(document.activeElement)
  useLayerHistory(back ? 2 : 1, back ?? close, true)
  return (
    <Dialog.Root
      open
      onOpenChange={open => {
        if (!open) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="shade fixed inset-0 z-[66] bg-black/50" />
        <Dialog.Content
          ref={approach}
          aria-describedby={undefined}
          data-sheet=""
          onInteractOutside={event => {
            if (event.target instanceof Element && event.target.closest('[data-paper-reader]'))
              event.preventDefault()
          }}
          onOpenAutoFocus={event => {
            if (opener.current?.closest('a, button, [role=button], [role=menuitem]')) return
            event.preventDefault()
            if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus()
          }}
          onCloseAutoFocus={e => {
            e.preventDefault()
            if (opener.current instanceof HTMLElement) opener.current.focus()
          }}
          className={
            'fixed inset-x-0 bottom-[calc(100dvh-var(--app-top,0px)-var(--app-height,100dvh))] z-[66] mx-auto max-h-[min(85dvh,var(--app-height,100dvh)-1rem)] max-w-[30rem] space-y-4 overflow-auto overscroll-contain rounded-t-[26px] bg-popover px-5 [--ground:hsl(var(--popover))] dark:bg-card dark:[--ground:hsl(var(--card))] pb-[max(24px,env(safe-area-inset-bottom))] pt-4 text-popover-foreground shadow-float outline-none [overflow-wrap:anywhere] [&_:is(h2,h3,th)]:[overflow-wrap:break-word] sm:bottom-auto sm:rounded-3xl ' +
            (pinned
              ? 'sm:top-[10dvh]' + (art ? ' max-sm:h-[85dvh]' : '')
              : 'sm:top-1/2 sm:-translate-y-1/2')
          }
        >
          {cover && <div className="-mx-5 -mt-4">{cover}</div>}
          <div
            className={
              cover
                ? ''
                : art
                  ? '-mx-5 flex items-end gap-3 border-b border-primary/40 pl-5 pr-[4.25rem]'
                  : 'flex items-center justify-between gap-2'
            }
          >
            {back && (
              <button
                type="button"
                className={iconButton + ' -ml-3' + (art ? ' mb-2 -mr-2' : '')}
                aria-label={'back from ' + title}
                onClick={back}
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <Dialog.Title
              className={
                cover
                  ? 'sr-only'
                  : art
                    ? 'flex-1 pb-3 text-[1.75rem] font-light leading-tight tracking-[-.03em]'
                    : 'text-xl font-semibold'
              }
            >
              {title}
            </Dialog.Title>
            {art}
            <Dialog.Close
              className={
                iconButton +
                (cover
                  ? ' absolute right-3 top-3 !mt-0 bg-popover text-popover-foreground dark:bg-card'
                  : art
                    ? ' absolute right-3 top-3'
                    : ' -mr-2')
              }
              aria-label="close"
            >
              <X size={18} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function Confirm({
  label,
  children,
  action,
  danger = true,
  icon,
}: {
  label: string
  children: ReactNode
  action: () => Promise<unknown> | void
  danger?: boolean
  icon?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  async function confirm() {
    setOpen(false)
    setBusy(true)
    try {
      await action()
    } catch {
      toast.error('could not complete this action. try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      {icon ? (
        <button
          aria-label={label}
          className={iconButton}
          disabled={busy}
          onClick={() => setOpen(true)}
        >
          {icon}
        </button>
      ) : (
        <Entry onClick={() => setOpen(true)} disabled={busy} danger={danger}>
          <Busy on={busy}>{label}</Busy>
        </Entry>
      )}
      {open && (
        <Sheet title={label} close={() => setOpen(false)}>
          <p>{children}</p>
          <div className="flex flex-wrap justify-end gap-3">
            <Dialog.Close className="min-h-[2.75rem] px-3">cancel</Dialog.Close>
            <button
              className={primary + (danger ? ' !bg-destructive !text-destructive-foreground' : '')}
              onClick={confirm}
            >
              {label}
            </button>
          </div>
        </Sheet>
      )}
    </>
  )
}
