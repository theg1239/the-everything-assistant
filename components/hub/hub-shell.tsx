'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { savePreferences } from '@/app/actions/preferences'
import dynamic from 'next/dynamic'
import { ArrowUp, ChevronDown, Ellipsis, Plus, Search, Undo, X } from '@/components/icons'
import { CAMPUS_PARTS } from '@/lib/campus/types'
import { setHubWish } from '@/app/actions/hub-pages'
import { noteVisit } from '@/app/hub/actions'
import { Entry, field, iconButton, primary, Sheet } from '../settings/controls'
import { Page, PageBar } from '../space'
import { Bones, Busy, Thinking } from '../ui/pending'
import { Facade } from '../buildings'
import { Street } from './street'
import type { Tool } from './lookups'
import { VTOPCredentialsDialog } from '../vtop-credentials-dialog'
import { LearnedLine } from './learned'
import { age, factSource, useCampus, type Initial } from './use-campus'
import { usePages } from './use-pages'

const StudyDocument = dynamic(() => import('./document').then(mod => mod.StudyDocument))
const Lookups = dynamic(() => import('./lookups'), {
  loading: () => <Bones of="lookups" widths={[42, 78, 60]} />,
})
const width = 'mx-auto w-full max-w-[45rem] px-6'
const quiet = 'min-h-11 text-[.8125rem] text-muted-foreground hover:text-foreground'
const heading =
  'text-[clamp(2.125rem,1.65rem+2vw,3rem)] font-light leading-[1.2] tracking-[-.03em] text-balance'
const firstWish = 'write my first study page using my courses and what is available so far.'
const topicsWish =
  'add a short practice example from the available course topics. upload dates do not tell you when a topic was taught. keep the rest of this page and its controls.'

type Layer =
  'wish' | 'pages' | 'lookups' | 'sync' | 'link' | 'rename' | { fact: string } | { tool: Tool }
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
  const fact = typeof layer === 'object' && 'fact' in layer ? layer.fact : undefined
  const tool = typeof layer === 'object' && 'tool' in layer ? layer.tool : undefined
  const source = fact ? factSource(fact) : undefined
  const live = fact ? facts.get(fact) : undefined
  const composer = (
    <div
      className={
        book.body
          ? width + ' shrink-0 pb-[max(16px,env(safe-area-inset-bottom))]'
          : 'rise w-full max-w-[40rem]'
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
        {paused && (
          <button className={quiet + ' text-left'} onClick={() => setLayer('link')}>
            VTOP didn’t accept your login · <span className="text-primary">relink</span>
          </button>
        )}
        {state.linked && !paused && (
          <button className={quiet + ' flex items-center gap-1'} onClick={() => setLayer('sync')}>
            {status}
            <ChevronDown size={13} />
          </button>
        )}
        {writing ? (
          <span className="flex min-h-11 items-center">
            <Thinking>writing</Thinking>
          </span>
        ) : (
          book.undo && (
            <button
              className="ml-auto flex min-h-11 items-center gap-2 text-primary"
              onClick={() => book.revert()}
            >
              <Undo size={15} />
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
        className="flex items-center gap-1 rounded-[20px] border bg-popover p-2 shadow-lift transition-colors duration-150 focus-within:border-primary dark:bg-card"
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
          className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground disabled:bg-secondary disabled:text-muted-foreground"
        >
          <ArrowUp size={20} />
        </button>
      </form>
    </div>
  )
  const name = page?.key === 'today' ? 'today' : (page?.title ?? 'study hub')
  return (
    <Page data-study>
      <PageBar
        title={
          <div className="flex min-w-0 flex-1 items-center">
            <button
              aria-haspopup="dialog"
              aria-label={'pages, ' + name}
              className="min-w-0 !shrink gap-1.5 !px-2 font-semibold tracking-tight !text-foreground"
              onClick={() => setLayer('pages')}
            >
              <span className="truncate">{name}</span>
              <ChevronDown size={15} className="shrink-0 text-muted-foreground" />
            </button>
            {page && page.key !== 'today' && (
              <button
                aria-label="page options"
                onClick={() => {
                  setTitle(page.title)
                  setLayer('rename')
                }}
              >
                <Ellipsis size={18} />
              </button>
            )}
          </div>
        }
      >
        <button aria-label="lookups" onClick={() => setLayer('lookups')}>
          <Search size={18} />
        </button>
      </PageBar>
      {book.body ? (
        <>
          <div ref={scroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className={width + ' pb-16 pt-8 md:pt-14'}>
              <div inert={writing} key={page?.key ?? 'first'} className={book.draft ? '' : 'rise'}>
                <StudyDocument
                  body={book.body}
                  marks={book.marks}
                  change={book.change}
                  facts={facts}
                  ask={ask}
                  inspect={fact => setLayer({ fact })}
                  streaming={!!book.draft}
                />
              </div>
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
          {composer}
        </>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-contain">
          <div className="flex flex-1 flex-col items-center justify-center gap-7 px-5 py-8 md:pb-4">
            <h1 className={heading + ' rise text-center'}>
              {writing
                ? 'writing your page'
                : unlinked
                  ? 'what are you studying?'
                  : 'what would you like to study?'}
            </h1>
            {!writing && composer}
            {unlinked && !writing && (
              <p className="rise text-center text-sm text-muted-foreground">
                or{' '}
                <button
                  className="min-h-11 font-medium text-primary"
                  onClick={() => setLayer('link')}
                >
                  link VTOP
                </button>{' '}
                for your courses and marks
              </p>
            )}
            {!writing && state.linked && !paused && !overnight && (
              <div className="rise text-center">
                <button
                  type="button"
                  className={primary}
                  aria-describedby="overnight-use"
                  aria-busy={enabling}
                  disabled={enabling}
                  onClick={enableOvernight}
                >
                  <Busy on={enabling}>write my page overnight</Busy>
                </button>
                <p id="overnight-use" className="mt-2 text-sm text-muted-foreground">
                  uses your chats, memories and VTOP records.
                </p>
                {enableFailed && (
                  <p role="alert">could not turn on overnight writing. try again.</p>
                )}
              </div>
            )}
          </div>
          <Street busy={writing} open={tool => setLayer({ tool })} />
        </div>
      )}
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
            <Busy on={busy}>refresh</Busy>
          </button>
        </Sheet>
      )}
      {fact && (
        <Sheet title={live?.about || 'live value'} close={close}>
          <p>{live?.value ?? 'unavailable'}</p>
          <p className="text-sm text-muted-foreground">
            {source
              ? source + ' · ' + age(state.sync.parts[source].syncedAt, now)
              : 'last update unknown'}
          </p>
        </Sheet>
      )}
      {(layer === 'lookups' || tool) && (
        <Sheet title={tool ?? 'lookups'} close={close} art={tool && <Facade name={tool} />}>
          <Lookups
            start={tool}
            courses={state.courses.map(course => course.title)}
            linked={state.linked && !paused}
            link={() => setLayer('link')}
            ask={ask}
          />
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
    </Page>
  )
}
