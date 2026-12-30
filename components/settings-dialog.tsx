'use client'

import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useRef, useState } from 'react'
import { signOut, useSession } from 'next-auth/react'
import { useTheme } from 'next-themes'
import {
  Archive,
  ArrowLeft,
  Brain,
  ChevronRight,
  GraduationCap,
  Plug,
  Settings2,
  ShieldCheck,
  X,
} from 'lucide-react'
import { isRecord } from '@/lib/json'
import { useMFA } from '@/contexts/mfa-context'
import { useMemorySettings } from '@/hooks/use-memories'
import { deleteAccountAction } from '@/app/actions/account'
import { clearLegacyVTOPClientState, useVTOPCredentialStatus } from '@/lib/vtop-credentials'
import { MfaSettings } from './mfa-settings'
import Preferences from './settings/general'
import Memories, { useSavedMemories } from './settings/memories'
import DataSettings, { useArchives } from './settings/data'
import { FeedbackSection } from './settings/feedback'
import { MCPServers } from './settings/servers'
import { Vtop } from './settings/vtop'
import { Confirm, Entry, iconButton, useLayerHistory } from './settings/controls'

interface SettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onTriggerOnboarding?: () => void
  initialSection?: string
}

const titles = {
  preferences: 'preferences',
  memories: 'memories',
  vtop: 'VTOP',
  account: 'account',
  security: 'two-step sign-in',
  data: 'chats & data',
  archives: 'archived chats',
  advanced: 'advanced',
  feedback: 'feedback',
  report: 'submit feedback',
  contribution: 'suggest knowledge',
}
type Page = keyof typeof titles
const parent: { [key in Page]?: Page } = {
  security: 'account',
  archives: 'data',
  report: 'feedback',
  contribution: 'feedback',
}

export function SettingsDialog({
  open,
  onOpenChange,
  initialSection,
  onTriggerOnboarding,
}: SettingsDialogProps) {
  const [page, setPage] = useState<Page | null>(initialSection === 'feedback' ? 'feedback' : null)
  useEffect(() => {
    function feedback(event: Event) {
      if (
        event instanceof CustomEvent &&
        isRecord(event.detail) &&
        event.detail.section === 'feedback'
      ) {
        setPage('feedback')
        onOpenChange(true)
      }
    }
    window.addEventListener('openSettings', feedback)
    return () => window.removeEventListener('openSettings', feedback)
  }, [onOpenChange])
  if (!open) return null
  return (
    <Settings
      page={page}
      navigate={setPage}
      close={() => {
        setPage(null)
        onOpenChange(false)
      }}
      tutorial={onTriggerOnboarding}
    />
  )
}

function Settings({
  page,
  navigate,
  close,
  tutorial,
}: {
  page: Page | null
  navigate: (page: Page | null) => void
  close: () => void
  tutorial?: () => void
}) {
  const { data: session } = useSession()
  const user = session?.user
  const { theme } = useTheme()
  const { requestStepUp } = useMFA()
  const memory = useMemorySettings()
  const memories = useSavedMemories(user?.id)
  const archives = useArchives(user?.id)
  const link = useVTOPCredentialStatus()
  const [phone, setPhone] = useState(() => matchMedia('(max-width:760px)').matches)
  const active = page ?? 'preferences'
  const section = parent[active] ?? active
  const opener = useRef(document.activeElement)
  const scroll = useRef<HTMLDivElement>(null)
  const backButton = useRef<HTMLButtonElement>(null)
  const previous = useRef(page)
  const rail = useRef<HTMLElement>(null)
  const index = phone && !page
  const canBack = !!parent[active] || (phone && !!page)
  const nav = [
    ['preferences', Settings2, theme],
    [
      'memories',
      Brain,
      memories.isError || memory.error
        ? 'unavailable'
        : memories.data
          ? memories.data.length +
            (memories.hasNextPage ? '+' : '') +
            ' saved' +
            (memory.enabled ? '' : ' (off)')
          : 'loading…',
    ],
    ['vtop', GraduationCap, link ? (link.linked ? 'linked' : 'not linked') : 'checking…'],
    ['account', ShieldCheck, 'two-step sign-in ' + (user?.mfaRequired ? 'on' : 'off')],
    [
      'data',
      Archive,
      archives.isError
        ? 'unavailable'
        : archives.data
          ? archives.data.length + (archives.hasNextPage ? '+' : '') + ' archived'
          : 'loading…',
    ],
    ['advanced', Plug, 'MCP servers'],
  ] as const

  function back() {
    if (canBack) navigate(parent[active] ?? null)
    else close()
  }
  useLayerHistory(1 + Number(phone && !!page) + Number(!!parent[active]), back)
  useEffect(() => {
    const media = matchMedia('(max-width:760px)')
    const change = () => setPhone(media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  useEffect(() => {
    const prev = previous.current
    previous.current = page
    if (prev === page) return
    if (scroll.current) scroll.current.scrollTop = 0
    if (!page) rail.current?.querySelector<HTMLButtonElement>('[data-page="' + prev + '"]')?.focus()
    else if (prev && parent[prev] === page) document.getElementById('open-' + prev)?.focus()
    else if (phone || parent[page]) backButton.current?.focus()
  }, [page, phone])

  async function logout(deleted = false) {
    clearLegacyVTOPClientState()
    await signOut(deleted ? { callbackUrl: '/login' } : undefined)
  }
  async function remove() {
    let result = await deleteAccountAction()
    if (!result.ok) {
      if (!(await requestStepUp())) return
      result = await deleteAccountAction()
      if (!result.ok) throw new Error('verification required')
    }
    await logout(true)
  }
  const name = user?.name || user?.email?.split('@')[0] || ''
  const closeButton = (
    <Dialog.Close aria-label="close settings" className={iconButton}>
      <X size={18} />
    </Dialog.Close>
  )
  return (
    <Dialog.Root
      open
      onOpenChange={next => {
        if (!next) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[61] bg-sidebar" />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={e => {
            e.preventDefault()
            ;(phone && page
              ? backButton.current
              : rail.current?.querySelector<HTMLElement>('button')
            )?.focus()
          }}
          onEscapeKeyDown={e => {
            e.preventDefault()
            back()
          }}
          onCloseAutoFocus={e => {
            e.preventDefault()
            if (opener.current instanceof HTMLElement) opener.current.focus()
          }}
          className="fixed inset-0 z-[61] m-auto flex [container-type:inline-size] h-dvh w-full rounded-[28px] bg-background text-foreground [overflow-wrap:anywhere] min-[761px]:h-[min(730px,94dvh)] min-[761px]:w-[min(1020px,95vw)] max-[760px]:rounded-none"
        >
          <Dialog.Title className="sr-only">settings</Dialog.Title>
          <aside
            ref={rail}
            inert={phone && !!page}
            data-allow-touch-scroll
            className={
              'flex min-w-0 flex-col px-[20px] pb-[max(18px,env(safe-area-inset-bottom))] pt-4 min-[761px]:w-[min(368px,39vw)] min-[761px]:px-0 min-[761px]:pl-[17px] min-[761px]:pt-7 ' +
              (phone && page
                ? 'w-full overflow-hidden bg-sidebar !px-[28px]'
                : 'w-full overflow-y-auto')
            }
          >
            <div className="flex items-center justify-between min-[761px]:pl-2">
              <h1
                className={
                  'font-semibold tracking-[-.04em] ' +
                  (phone && page
                    ? 'text-2xl text-muted-foreground'
                    : 'text-[min(2.125rem,13vw)] leading-tight')
                }
              >
                settings
              </h1>
              {index && closeButton}
            </div>
            <div
              className={
                'relative z-10 flex items-center gap-3 rounded-[20px] min-[761px]:mr-8 ' +
                (phone && page
                  ? 'my-4 [&_div]:truncate'
                  : 'mt-5 bg-popover p-[18px] shadow-lift min-[761px]:mt-7 min-[761px]:bg-card dark:min-[761px]:bg-popover min-[761px]:shadow-none')
              }
            >
              <span
                aria-hidden
                className="grid size-[48px] shrink-0 place-items-center rounded-full bg-primary text-[min(1.25rem,6vw)] font-semibold lowercase text-primary-foreground"
              >
                {name
                  .split(/\s+/)
                  .map(word => word[0])
                  .slice(0, 2)
                  .join('')}
              </span>
              <div className="min-w-0">
                <div className="text-[1.0625rem] font-semibold">{name}</div>
                <div className="text-sm text-muted-foreground">{user?.email}</div>
              </div>
            </div>
            <nav className="-mt-5 rounded-b-3xl bg-card px-[20px] pb-3 pt-9 min-[761px]:space-y-1 min-[761px]:bg-transparent min-[761px]:px-0">
              {nav.map(([key, Icon, status]) => (
                <button
                  key={key}
                  data-page={key}
                  aria-current={!index && section === key ? 'page' : undefined}
                  onClick={() => navigate(key)}
                  className="flex min-h-[64px] w-full items-center gap-[10px] text-left font-medium outline-offset-[-2px] border-border max-[760px]:[&:nth-child(3)]:border-b max-[760px]:[&:nth-child(5)]:border-b min-[761px]:min-h-[52px] min-[761px]:rounded-l-[14px] min-[761px]:py-3 min-[761px]:pl-4 min-[761px]:pr-8 min-[761px]:hover:bg-secondary min-[761px]:aria-[current]:bg-popover min-[761px]:aria-[current]:text-primary dark:min-[761px]:aria-[current]:bg-card"
                >
                  <Icon className="shrink-0" size={19} />
                  <span className="flex flex-1 flex-wrap items-center justify-between gap-x-2">
                    {titles[key]}
                    <span className="text-[.8125rem] font-normal text-muted-foreground">
                      {status}
                    </span>
                  </span>
                  {phone && <ChevronRight size={16} className="shrink-0 text-muted-foreground" />}
                </button>
              ))}
            </nav>
            <div className="mx-4 mt-2 flex flex-wrap gap-x-6 text-sm font-medium text-muted-foreground min-[761px]:mr-8 min-[761px]:mt-auto min-[761px]:justify-between">
              <button
                className="min-h-[44px]"
                data-page="feedback"
                onClick={() => navigate('feedback')}
              >
                feedback
              </button>
              <button
                className="min-h-[44px]"
                onClick={() => {
                  close()
                  if (tutorial) tutorial()
                  else window.dispatchEvent(new CustomEvent('triggerOnboarding'))
                }}
              >
                view tutorial
              </button>
            </div>
          </aside>
          <section
            hidden={index}
            className="relative z-10 flex min-w-0 flex-1 flex-col rounded-[28px] bg-popover shadow-float dark:bg-card max-[760px]:absolute max-[760px]:inset-0 max-[760px]:top-[min(140px,19dvh)] max-[760px]:rounded-b-none [@container(max-width:19rem)]:!top-0 [@media(max-height:480px)]:!top-0 [&[hidden]]:hidden"
          >
            <div className="flex shrink-0 items-center gap-1 px-2 py-[12px] min-[761px]:gap-3 min-[761px]:pl-9 min-[761px]:pr-6 min-[761px]:pt-6">
              {canBack && (
                <button ref={backButton} className={iconButton} onClick={back} aria-label="back">
                  <ArrowLeft size={18} />
                </button>
              )}
              <h2 className="flex-1 text-[min(1.4375rem,8vw)] font-semibold leading-tight tracking-[-.04em] min-[761px]:text-[2rem]">
                {titles[active]}
              </h2>
              {closeButton}
            </div>
            <div
              ref={scroll}
              className="min-h-0 overflow-y-auto overscroll-contain px-[20px] pb-[max(32px,env(safe-area-inset-bottom))] pt-2 min-[761px]:px-9"
              data-allow-touch-scroll
            >
              <div key={active}>
                {!index && active === 'preferences' && <Preferences />}
                {active === 'memories' && <Memories memory={memory} list={memories} />}
                {active === 'vtop' && <Vtop />}
                {active === 'account' && (
                  <div className="divide-y divide-border">
                    <div className="py-4">
                      {name}
                      <small className="block text-muted-foreground">{user?.email}</small>
                    </div>
                    <Entry id="open-security" onClick={() => navigate('security')}>
                      two-step sign-in{' '}
                      <span className="text-sm text-muted-foreground">
                        {user?.mfaMethod?.replace('_', ' ') || 'off'}
                      </span>
                    </Entry>
                    <Confirm label="log out" danger={false} action={() => logout()}>
                      log out on this device?
                    </Confirm>
                    <Confirm label="delete account" action={remove}>
                      this permanently deletes your account, chats and memories.
                    </Confirm>
                  </div>
                )}
                {active === 'security' && <MfaSettings />}
                {section === 'data' && (
                  <DataSettings
                    list={archives}
                    archives={active === 'archives'}
                    showArchives={() => navigate('archives')}
                    close={close}
                  />
                )}
                {active === 'advanced' && <MCPServers />}
              </div>
              <div hidden={section !== 'feedback'}>
                <FeedbackSection
                  view={
                    active === 'report'
                      ? 'feedback'
                      : active === 'contribution'
                        ? 'contribute'
                        : 'menu'
                  }
                  setView={view =>
                    navigate(
                      view === 'feedback'
                        ? 'report'
                        : view === 'contribute'
                          ? 'contribution'
                          : 'feedback'
                    )
                  }
                />
              </div>
            </div>
          </section>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
