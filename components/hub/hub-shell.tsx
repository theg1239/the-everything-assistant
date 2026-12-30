'use client'

import * as Dialog from '@radix-ui/react-dialog'
import { useContext, useEffect, useEffectEvent, useRef, useState } from 'react'
import { ArrowLeft, Menu, X } from 'lucide-react'
import { toast } from 'sonner'
import { sendBriefing } from '@/app/actions/briefing'
import { usePreferences } from '@/hooks/use-preferences'
import { useSidebar } from '@/contexts/sidebar-context'
import { HUB_BRIEFING_ACTION_EVENT } from '@/lib/hub/constants'
import { buildDailyBriefingContext, formatPreferenceTimeLabel } from '@/lib/hub/daily-briefing'
import { useVTOPCredentialStatus } from '@/lib/vtop-credentials'
import {
  HUB_COMMANDS,
  type HubVTOPCommand,
  type PersonalHubSnapshot,
  type PersonalHubState,
} from '@/types/hub'
import { asRecord } from '@/components/narrow'
import { Entry, iconButton, useLayerHistory } from '../settings/controls'
import { HubStateContext } from './hub-store'
import { HubToolProvider, type HubToolExecutor } from './hub-tools-context'
import { Dashboard, panels, type Page } from './dashboard'
import { minutes, timeLabel, today } from './schedule'
import type { HubProps } from './hub'
import { ResultBottomSheet } from './result-bottom-sheet'
import VTOPPanel from './panels/vtop-panel'
import PastPapersPanel from './panels/past-papers-panel'
import MessMenuPanel from './panels/mess-menu-panel'
import PlacementPanel from './panels/placement-panel'
import FacultyPanel from './panels/faculty-panel'
import SyllabiPanel from './panels/syllabi-panel'

const tools = {
  papers: PastPapersPanel,
  mess: MessMenuPanel,
  placements: PlacementPanel,
  faculty: FacultyPanel,
  syllabi: SyllabiPanel,
}
const titles = { ...panels, briefing: 'daily briefing', schedule: 'today’s schedule' }

export default function HubShell({ actions, onClose, onLink }: HubProps) {
  const initial = useContext(HubStateContext)
  const [state, setState] = useState<PersonalHubState>()
  const [page, setPage] = useState<Page | null>(null)
  const [viewer, setViewer] = useState<PersonalHubSnapshot | null>(null)
  const [now, setNow] = useState(() => new Date())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [offline, setOffline] = useState(!navigator.onLine)
  const { setIsOpen } = useSidebar()
  const { data: preferences } = usePreferences()
  const daily = preferences?.dailyBriefing
  const status = useVTOPCredentialStatus()
  const opener = useRef(document.activeElement)
  const lastButton = useRef<string | undefined>(undefined)
  const backButton = useRef<HTMLButtonElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const position = useRef(0)
  const linked = state?.isLinked && status?.linked !== false
  const Panel = page && page in tools ? tools[page as keyof typeof tools] : null

  useEffect(() => {
    let active = true
    initial?.then(
      value => {
        if (active) setState(value)
      },
      () => {
        if (active) setError('could not load the hub')
      }
    )
    return () => {
      active = false
    }
  }, [initial])
  useEffect(() => {
    const tick = () => {
      setNow(new Date())
      setOffline(!navigator.onLine)
    }
    const timer = setInterval(tick, 30000)
    window.addEventListener('online', tick)
    window.addEventListener('offline', tick)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', tick)
      window.removeEventListener('offline', tick)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  function link() {
    onClose()
    onLink()
  }
  function open(next: Page) {
    if (!page) {
      lastButton.current = next
      position.current = scroller.current?.scrollTop ?? 0
    }
    setPage(next)
  }
  function back() {
    if (viewer) setViewer(null)
    else if (page) setPage(null)
    else onClose()
  }
  useLayerHistory(1 + Number(!!page), back)
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = page ? 0 : position.current
    if (page) backButton.current?.focus()
    else if (lastButton.current)
      scroller.current
        ?.querySelector<HTMLButtonElement>('[data-hub="' + lastButton.current + '"]')
        ?.focus({ preventScroll: true })
  }, [page])
  useEffect(() => {
    if (page !== 'briefing') return
    const end = minutes(daily?.dismissTime ?? '07:30')
    const current = new Date()
    const delay =
      end === null
        ? 0
        : (end - current.getHours() * 60 - current.getMinutes()) * 60000 -
          current.getSeconds() * 1000
    if (delay <= 0) return
    const timer = setTimeout(() => setPage(null), delay)
    return () => clearTimeout(timer)
  }, [page, daily?.dismissTime])

  async function refresh(cacheOnly = false) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (cacheOnly) {
        const result = await actions.refreshState()
        if (!result.ok) throw new Error()
        setState(result.data)
      } else {
        const result = await actions.syncBatch()
        if (!result.ok) throw new Error()
        if (result.data.requiresCredentials) return link()
        setState(result.data.state)
        if (result.data.failed.length)
          setError('could not update ' + result.data.failed.map(f => f.command).join(', '))
      }
    } catch {
      setError(cacheOnly ? 'could not load the hub' : 'sync failed')
    } finally {
      setBusy(false)
    }
  }

  async function run(command: HubVTOPCommand) {
    if (!linked) return link()
    setBusy(true)
    setError('')
    try {
      const result = await actions.refreshVTOP(command)
      if (!result.ok) {
        if (result.requiresCredentials) return link()
        setError(result.error)
        return
      }
      const snapshot = result.snapshot
      setState(
        old =>
          old && {
            ...old,
            lastSyncedAt: snapshot.fetchedAt,
            snapshots: [snapshot, ...old.snapshots.filter(item => item.command !== command)],
          }
      )
      setViewer(snapshot)
    } catch {
      setError('could not update ' + command)
    } finally {
      setBusy(false)
    }
  }
  function view(command: HubVTOPCommand) {
    const snapshot = state?.snapshots.find(item => item.command === command)
    if (snapshot && linked) setViewer(snapshot)
    else void run(command)
  }
  const external = useEffectEvent((e: Event) => {
    const value = e instanceof CustomEvent ? asRecord(e.detail)?.command : null
    const command = HUB_COMMANDS.find(c => c === value)
    if (command) void run(command)
  })
  useEffect(() => {
    const handle = (event: Event) => external(event)
    window.addEventListener(HUB_BRIEFING_ACTION_EVENT, handle)
    return () => window.removeEventListener(HUB_BRIEFING_ACTION_EVENT, handle)
  }, [])
  const execute: HubToolExecutor = async (name, args) => {
    const result = await actions.runTool(name, args)
    if (result.ok) return result.data
    if (result.code === 'invalid')
      throw new Error(name === 'getMessMenu' ? 'choose a valid date' : 'check your search fields')
    throw new Error(result.code === 'limited' ? 'try again later' : 'could not load results')
  }
  async function email() {
    setSending(true)
    try {
      const result = await sendBriefing({})
      if (result.ok) toast.success('briefing sent')
      else
        toast.error(result.code === 'limited' ? 'try again in an hour' : 'could not send briefing')
    } catch {
      toast.error('could not send briefing')
    } finally {
      setSending(false)
    }
  }
  const briefing =
    page === 'briefing' && linked ? buildDailyBriefingContext(state.snapshots, now) : null
  const schedule = page === 'schedule' && linked ? today(state.snapshots, now) : null
  const loadFailed = !state?.isLinked && status?.linked
  return (
    <Dialog.Root
      open
      onOpenChange={next => {
        if (!next) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[61] bg-background" />
        <Dialog.Content
          aria-describedby={undefined}
          onEscapeKeyDown={e => {
            e.preventDefault()
            back()
          }}
          onCloseAutoFocus={e => {
            e.preventDefault()
            if (opener.current instanceof HTMLElement) opener.current.focus()
          }}
          className="fixed inset-0 z-[61] flex h-dvh flex-col [&~[data-radix-popper-content-wrapper]]:!z-[65] bg-background text-foreground tabular-nums [overflow-wrap:anywhere]"
          onKeyDown={e => {
            if (
              e.altKey ||
              e.ctrlKey ||
              e.metaKey ||
              (e.target instanceof Element &&
                e.target.closest('input,textarea,select,[role=combobox],[contenteditable=true]'))
            )
              return
            if (e.key === '1') setPage(null)
            const item = (Object.keys(panels) as (keyof typeof panels)[])[Number(e.key) - 2]
            if (item) open(item)
          }}
        >
          <div className="flex min-h-[60px] shrink-0 items-center gap-[8px] px-[10px] md:px-6">
            {page ? (
              <button ref={backButton} aria-label="back" onClick={back} className={iconButton}>
                <ArrowLeft size={18} />
              </button>
            ) : (
              <button
                aria-label="open sidebar"
                className={iconButton + ' bg-secondary md:bg-transparent'}
                onClick={() => {
                  onClose()
                  setIsOpen(true)
                }}
              >
                <Menu size={18} />
              </button>
            )}
            <Dialog.Title className="mx-auto rounded-full bg-secondary px-[14px] py-2 text-center text-sm font-semibold md:ml-0 md:bg-transparent md:px-0">
              {page ? titles[page] : 'campus hub'}
            </Dialog.Title>
            <Dialog.Close
              className={iconButton + ' bg-secondary md:bg-transparent'}
              aria-label="close hub"
            >
              <X size={18} />
            </Dialog.Close>
          </div>
          <div
            ref={scroller}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
            data-allow-touch-scroll
          >
            <main className="mx-auto w-full max-w-[868px] px-[20px] pb-[max(40px,env(safe-area-inset-bottom))] pt-4 md:px-6 md:pt-8">
              {(error || offline || loadFailed) && (
                <div role="alert" className="mb-4 text-warning">
                  {offline ? 'offline' : error || 'could not load the hub'}{' '}
                  {!offline && (
                    <button
                      disabled={busy}
                      className="min-h-[44px] text-primary"
                      onClick={() => refresh(!state || !!loadFailed)}
                    >
                      retry
                    </button>
                  )}
                </div>
              )}
              {!state ? (
                !error && <p role="status">loading campus hub…</p>
              ) : page ? (
                <div className="rounded-3xl bg-card p-[10px] sm:p-[16px] shadow-lift [&>div.bg-transparent>div]:px-0 [&_button]:h-auto [&_button]:min-h-[44px] [&_button]:whitespace-normal [&_input]:text-base [&_input[type=date]]:px-[6px]">
                  {Panel && (
                    <HubToolProvider value={execute}>
                      <Panel />
                    </HubToolProvider>
                  )}
                  {page === 'vtop' && (
                    <VTOPPanel
                      linked={!!linked}
                      onLink={link}
                      busy={busy}
                      run={run}
                      snapshots={linked ? state.snapshots : []}
                      show={setViewer}
                    />
                  )}
                  {schedule && (
                    <>
                      <div className="divide-y divide-border">
                        {schedule.lessons.map((lesson, i) => (
                          <div key={i} className="flex flex-wrap items-center gap-3 py-4">
                            <span className="text-sm text-muted-foreground">
                              {timeLabel(lesson.start)}
                              {lesson.end !== null && ' to ' + timeLabel(lesson.end)}
                            </span>
                            <span className="flex-[1_1_9em]">{lesson.subject}</span>
                            <strong>{lesson.room}</strong>
                          </div>
                        ))}
                      </div>
                      <Entry onClick={() => view('timetable')}>full timetable</Entry>
                    </>
                  )}
                  {briefing && (
                    <>
                      {briefing.messages.map(m => (
                        <div key={m.id} className="mb-4">
                          <p className={m.tone === 'alert' ? 'text-warning' : ''}>{m.primary}</p>
                          <small className="text-muted-foreground">{m.supporting}</small>
                        </div>
                      ))}
                      {briefing.examPrompt && (
                        <div className="flex flex-wrap gap-3">
                          <button onClick={() => open('syllabi')}>syllabus</button>
                          <button onClick={() => open('papers')}>past papers</button>
                          <button onClick={() => open('vtop')}>course materials</button>
                        </div>
                      )}
                      {briefing.actions.map(a => (
                        <Entry key={a.id} disabled={busy} onClick={() => run(a.command)}>
                          {a.label}
                        </Entry>
                      ))}
                      <button className="text-primary" onClick={back}>
                        close briefing
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <>
                  {!loadFailed && (
                    <Dashboard
                      state={linked ? state : { isLinked: false, snapshots: [] }}
                      now={now}
                      open={open}
                      view={view}
                      refresh={() => refresh()}
                      busy={busy || offline}
                      link={link}
                    />
                  )}
                  {linked && (
                    <div className="mt-5 flex flex-wrap gap-x-6 text-sm font-medium text-primary [&_button]:min-h-[44px]">
                      <button data-hub="briefing" onClick={() => open('briefing')}>
                        daily briefing
                      </button>
                      {daily?.emailEnabled && (
                        <button disabled={sending} onClick={email}>
                          {sending
                            ? 'sending…'
                            : 'email summary · ' +
                              formatPreferenceTimeLabel(daily.emailTime ?? '07:30')}
                        </button>
                      )}
                      <button disabled={busy || offline} onClick={() => refresh(true)}>
                        reload cache
                      </button>
                    </div>
                  )}
                </>
              )}
            </main>
          </div>
          {viewer && linked && (
            <ResultBottomSheet result={viewer} onClose={() => setViewer(null)} onShare={onClose} />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
