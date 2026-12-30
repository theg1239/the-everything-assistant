'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { savePreferences } from '@/app/actions/preferences'
import dynamic from 'next/dynamic'
import { ArrowUp, ChevronDown, Ellipsis, Plus, Search, Undo2, X } from 'lucide-react'
import { CAMPUS_PARTS } from '@/lib/campus/types'
import { setHubWish } from '@/app/actions/hub-pages'
import { noteVisit } from '@/app/hub/actions'
import { Entry, field, iconButton, primary, Sheet } from '../settings/controls'
import { VTOPCredentialsDialog } from '../vtop-credentials-dialog'
import { LearnedLine } from './learned'
import { age, factSource, useCampus, type Initial } from './use-campus'
import { usePages } from './use-pages'

const StudyDocument = dynamic(() => import('./document').then(mod => mod.StudyDocument))
const Lookups = dynamic(() => import('./lookups'))
const width = 'mx-auto w-full max-w-[758px] px-4 md:px-6'
const quiet = 'min-h-11 text-[.8125rem] text-muted-foreground hover:text-foreground'
const heading =
  'text-[clamp(2rem,1.6rem+2.65vw,3.375rem)] font-semibold leading-[1.09] tracking-[-.047em] text-balance'
const firstWish = 'write my first study page using my courses and what is available so far.'
const topicsWish =
  'add a short practice example from the available course topics. upload dates do not tell you when a topic was taught. keep the rest of this page and its controls.'

type Layer = 'wish' | 'pages' | 'lookups' | 'sync' | 'link' | 'rename' | { fact: string }
export function StudyHub({ initial }: { initial: Initial }) {
  const router = useRouter()
  const { state, facts, now, busy, error, sync, reload, ready } = useCampus(initial)
  const book = usePages(initial.state.pages)
  const { page, writing } = book
  const [layer, setLayer] = useState<Layer>()
  const [wish, setWish] = useState('')
  const [create, setCreate] = useState(false)
  const [preference, setPreference] = useState(initial.wish)
  const [wishError, setWishError] = useState(false)
  const [title, setTitle] = useState('')
  const [enriched, setEnriched] = useState(false)
  const [linkedHere, setLinkedHere] = useState(false)
  const [overnight, setOvernight] = useState(initial.overnight)
  const [enabling, setEnabling] = useState(false)
  const [enableFailed, setEnableFailed] = useState(false)
  const queries = useQueryClient()
  const opened = useRef(false)
  const started = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const paused = state.sync.state === 'paused'
  const unlinked = !state.linked && !paused
  const ages = Object.values(state.sync.parts)
  const oldest = ages.flatMap(p => (p.syncedAt ? [p.syncedAt] : [])).sort()[0]
  const status =
    error ||
    (busy || state.sync.state === 'syncing'
      ? 'syncing'
      : ages.some(p => p.error)
        ? 'some data is out of date'
        : oldest
          ? 'synced ' + age(oldest, now)
          : 'not synced')
  const start = useEffectEvent(() => {
    if (!opened.current) {
      opened.current = true
      void noteVisit().catch(() => {})
    }
    if (
      started.current ||
      page ||
      writing ||
      wish ||
      !state.linked ||
      paused ||
      !ready ||
      !(overnight || linkedHere)
    )
      return
    started.current = true
    void book.write(firstWish, true)
  })
  useEffect(() => {
    start()
  }, [ready, linkedHere, state.linked, overnight])
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0
  }, [page?.key, book.draft !== undefined])
  const close = () => setLayer(undefined)
  function ask(text: string) {
    try {
      sessionStorage.setItem('prefilled-query', text)
      router.push('/')
    } catch {
      setWish(text)
      close()
      input.current?.focus()
    }
  }
  function newPage() {
    setCreate(!create)
    input.current?.focus()
  }
  async function submit() {
    const request = wish.trim()
    if (!request || writing) return
    const courses = unlinked && !page
    const ok = await book.write(
      courses
        ? 'my courses are ' +
            request +
            '. make a study page using the syllabus, past papers where available and subject knowledge.'
        : request,
      create || !page
    )
    if (ok) {
      setWish(current => (current.trim() === request ? '' : current))
      setCreate(false)
    }
  }
  async function enableOvernight() {
    setEnabling(true)
    setEnableFailed(false)
    const result = await savePreferences({ dailyBriefing: { overnight: true } }).catch(() => null)
    setEnabling(false)
    if (!result?.ok || !result.data.dailyBriefing?.overnight) {
      setEnableFailed(true)
      return
    }
    setOvernight(true)
    void queries.invalidateQueries({ queryKey: ['preferences'] })
  }
  async function saveWish() {
    const result = await setHubWish(preference).catch(() => null)
    setWishError(!result?.ok)
    if (result?.ok) close()
  }
  const source = typeof layer === 'object' ? factSource(layer.fact) : undefined
  const live = typeof layer === 'object' ? facts.get(layer.fact) : undefined
  const linkButton = (
    <button
      className={paused ? primary : 'min-h-11 shrink-0 text-sm font-medium text-primary'}
      onClick={() => setLayer('link')}
    >
      {paused ? 'relink VTOP' : 'link VTOP'}
    </button>
  )
  const composer = (
    <div
      className={
        book.body ? width + ' shrink-0 pb-[max(12px,env(safe-area-inset-bottom))]' : 'my-6'
      }
    >
      {(book.error || book.unsaved) && (
        <p role="alert" className="text-sm text-warning">
          {book.unsaved ? (
            <button className="min-h-11" onClick={() => book.flush()}>
              marks not saved · retry
            </button>
          ) : (
            book.error
          )}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
        {state.linked && !paused && (
          <button className={quiet + ' flex items-center gap-1'} onClick={() => setLayer('sync')}>
            {status}
            <ChevronDown size={13} />
          </button>
        )}
        {writing ? (
          <span className={quiet + ' flex items-center'} role="status">
            writing…
          </span>
        ) : (
          book.undo && (
            <button
              className="ml-auto flex min-h-11 items-center gap-2 text-primary"
              onClick={() => book.revert()}
            >
              <Undo2 size={15} />
              undo{' '}
              {book.undo.type === 'remove'
                ? 'removal'
                : book.undo.type === 'rename'
                  ? 'rename'
                  : 'edit'}
            </button>
          )
        )}
      </div>
      <form
        className="flex items-center gap-1 rounded-[30px] bg-white p-2 shadow-lift focus-within:ring-2 focus-within:ring-primary dark:bg-card"
        onSubmit={e => {
          e.preventDefault()
          void submit()
        }}
      >
        {page && (
          <button
            type="button"
            className={
              iconButton + ' rounded-full aria-pressed:bg-secondary aria-pressed:text-primary'
            }
            aria-pressed={create}
            aria-label="new page"
            disabled={writing}
            onClick={newPage}
          >
            {create ? <X size={18} /> : <Plus size={19} />}
          </button>
        )}
        <input
          ref={input}
          aria-label={
            !page && unlinked ? 'courses' : create || !page ? 'new page' : 'change this page'
          }
          value={wish}
          maxLength={1000}
          onChange={e => setWish(e.target.value)}
          className="min-h-11 min-w-0 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-muted-foreground focus-visible:!outline-none"
          placeholder={
            !page && unlinked
              ? 'your course names or codes'
              : create || !page
                ? 'ask for a new page'
                : 'change this page'
          }
        />
        <button
          type="submit"
          aria-label={create || !page ? 'write page' : 'update page'}
          disabled={!wish.trim() || writing}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:bg-secondary disabled:text-muted-foreground"
        >
          <ArrowUp size={20} />
        </button>
      </form>
    </div>
  )
  return (
    <main
      id="main-content"
      data-study
      className="fixed inset-0 z-[61] flex h-dvh flex-col bg-background text-foreground tabular-nums [overflow-wrap:anywhere]"
      style={{ height: 'var(--app-height,100dvh)' }}
    >
      <nav
        aria-label="study hub"
        className={width + ' flex min-h-[60px] shrink-0 items-center gap-1'}
      >
        <button
          aria-haspopup="dialog"
          aria-label={'pages, ' + (page?.key === 'today' ? 'today' : (page?.title ?? 'study hub'))}
          className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl pr-2 text-sm font-medium"
          onClick={() => setLayer('pages')}
        >
          <span className="truncate">
            {page?.key === 'today' ? 'today' : (page?.title ?? 'study hub')}
          </span>
          <ChevronDown size={15} className="shrink-0 text-muted-foreground" />
        </button>
        {page && page.key !== 'today' && (
          <button
            className={iconButton}
            aria-label="page options"
            onClick={() => {
              setTitle(page.title)
              setLayer('rename')
            }}
          >
            <Ellipsis size={18} />
          </button>
        )}
        <div className="ml-auto flex">
          <button className={iconButton} aria-label="lookups" onClick={() => setLayer('lookups')}>
            <Search size={18} />
          </button>
          <button
            className={iconButton + ' -mr-2'}
            aria-label="close hub"
            onClick={() => router.push('/')}
          >
            <X size={19} />
          </button>
        </div>
      </nav>
      <div
        ref={scroll}
        data-allow-touch-scroll
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className={width + ' pb-10 pt-6 md:pt-14'}>
          {paused && (
            <div className="mb-5 flex flex-wrap items-center gap-x-4 text-sm">
              <p>sync is paused to protect your account. VTOP rejected your login.</p>
              {linkButton}
            </div>
          )}
          {book.body ? (
            <div inert={writing}>
              <StudyDocument
                key={page?.key ?? 'first'}
                body={book.body}
                marks={book.marks}
                change={book.change}
                facts={facts}
                ask={ask}
                inspect={fact => setLayer({ fact })}
                streaming={!!book.draft}
              />
            </div>
          ) : (
            <div className="space-y-4 pt-[8dvh]">
              <h1 className={heading}>
                {writing
                  ? 'writing your first page…'
                  : unlinked
                    ? 'what are you studying?'
                    : 'what would you like to study?'}
              </h1>
              {!writing && (
                <p className="max-w-[32em] leading-relaxed">
                  {unlinked
                    ? 'enter your courses for practice based on the syllabus and available past papers.'
                    : 'ask for a page about a topic, a course or an exam.'}
                </p>
              )}
            </div>
          )}
          {!book.body && composer}
          {!page && !writing && state.linked && !paused && !overnight && (
            <div className="mt-6">
              <button
                type="button"
                className={primary}
                aria-describedby="overnight-use"
                disabled={enabling}
                onClick={enableOvernight}
              >
                {enabling ? 'turning on…' : 'write my page overnight'}
              </button>
              <p id="overnight-use" className="mt-2 text-sm text-muted-foreground">
                uses your chats, memories and vtop records.
              </p>
              {enableFailed && <p role="alert">could not turn on overnight writing. try again.</p>}
            </div>
          )}
          {unlinked && (
            <div className="mt-6 flex items-baseline gap-x-3 text-sm text-muted-foreground">
              {linkButton}
              <p className="max-w-[30em]">
                to include your timetable, marks, deadlines and lecture topics.
              </p>
            </div>
          )}
          {page &&
            !writing &&
            !enriched &&
            state.lectures.some(
              l =>
                !initial.state.lectures.some(
                  prior => l.topic === prior.topic && l.course === prior.course
                )
            ) && (
              <button
                className={quiet + ' mt-4 text-primary'}
                onClick={async () => {
                  if (await book.write(topicsWish, false)) setEnriched(true)
                }}
              >
                add practice from course topics
              </button>
            )}
          {page?.writtenBy === 'dream' && <LearnedLine notes={state.learned} />}
        </div>
      </div>
      {book.body && composer}
      {layer === 'pages' && (
        <Sheet title="study hub" close={close}>
          <div className="divide-y divide-border">
            {book.pages.map(p => (
              <Entry
                key={p.key}
                disabled={writing}
                onClick={() => {
                  book.select(p.key)
                  setCreate(false)
                  close()
                }}
              >
                <span className={page?.key === p.key ? 'text-primary' : ''}>
                  {p.key === 'today' ? 'today' : p.title}
                </span>
              </Entry>
            ))}
          </div>
          {overnight && <Entry onClick={() => setLayer('wish')}>what to include overnight</Entry>}
          <button
            className={primary}
            disabled={writing}
            onClick={() => {
              setCreate(true)
              close()
              requestAnimationFrame(() => input.current?.focus())
            }}
          >
            new page
          </button>
        </Sheet>
      )}
      {layer === 'wish' && (
        <Sheet title="overnight" close={close}>
          <form
            className="grid gap-4"
            onSubmit={e => {
              e.preventDefault()
              void saveWish()
            }}
          >
            <label className="grid gap-2">
              what should tomorrow’s page include?
              <textarea
                className={field}
                rows={3}
                value={preference}
                onChange={e => setPreference(e.target.value)}
                maxLength={1200}
              />
            </label>
            {wishError && <p role="alert">could not save. try again.</p>}
            <button className={primary}>save</button>
          </form>
        </Sheet>
      )}
      {layer === 'rename' && page && (
        <Sheet title="page options" close={close}>
          <form
            className="grid gap-3"
            onSubmit={e => {
              e.preventDefault()
              close()
              void book.rename(title.trim())
            }}
          >
            <label className="grid gap-2">
              page name
              <input
                autoFocus
                className={field}
                maxLength={120}
                value={title}
                onChange={e => setTitle(e.target.value)}
              />
            </label>
            <div className="flex justify-between">
              <button
                type="button"
                className="min-h-11 text-destructive"
                disabled={writing}
                onClick={() => {
                  close()
                  void book.remove()
                }}
              >
                remove page
              </button>
              <button disabled={!title.trim() || writing} className={primary}>
                rename
              </button>
            </div>
          </form>
        </Sheet>
      )}
      {layer === 'sync' && (
        <Sheet title="sync" close={close}>
          <dl className="divide-y divide-border text-sm">
            {CAMPUS_PARTS.map(part => {
              const p = state.sync.parts[part]
              return (
                <div key={part} className="flex flex-wrap justify-between gap-2 py-3">
                  <dt>{part === 'da' ? 'assignments' : part.replace('-', ' ')}</dt>
                  <dd className={p.error ? 'text-warning' : 'text-muted-foreground'}>
                    {p.error ? 'could not update · ' : ''}
                    {age(p.syncedAt, now)}
                  </dd>
                </div>
              )
            })}
          </dl>
          <button className={primary} disabled={paused || busy} onClick={() => sync(true)}>
            {busy ? 'syncing…' : 'refresh'}
          </button>
        </Sheet>
      )}
      {typeof layer === 'object' && (
        <Sheet title={live?.about || 'live value'} close={close}>
          <p>{live?.value ?? 'unavailable'}</p>
          <p className="text-sm text-muted-foreground">
            {source
              ? source + ' · ' + age(state.sync.parts[source].syncedAt, now)
              : 'last update unknown'}
          </p>
        </Sheet>
      )}
      {layer === 'lookups' && (
        <Sheet title="lookups" close={close}>
          <Lookups linked={state.linked && !paused} link={() => setLayer('link')} ask={ask} />
        </Sheet>
      )}
      <VTOPCredentialsDialog
        isOpen={layer === 'link'}
        onClose={close}
        onSubmit={() => {
          setLinkedHere(true)
          void reload()
        }}
      />
    </main>
  )
}
