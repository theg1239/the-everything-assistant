'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  openPerson,
  pausePerson,
  readPersonChats,
  readTranscript,
  resetUserLimits,
  searchPeople,
  signOutPerson,
} from '@/app/actions/mgmt'
import { ArrowLeft, Search } from '@/components/icons'
import { Confirm, Entry, iconButton, row, Sheet } from '@/components/settings/controls'
import { Bones, Busy } from '@/components/ui/pending'
import type { Result } from '@/lib/action'
import type { PersonDetail, PersonRow } from '@/lib/mgmt/people'
import { card, dayName, Fact, full, short } from './parts'

type Found = { people: PersonRow[]; more: boolean }
const failed = () => void toast.error('could not load this. try again.')
const more = 'min-h-12 w-full text-primary disabled:opacity-60'

const answer = <T,>(request: Promise<Result<T>>) =>
  request.then(result => (result.ok ? result.data : null)).catch(() => null)

function usePages<T>(load: (offset: number) => Promise<{ items: T[]; more: boolean } | null>) {
  const [items, setItems] = useState<T[]>()
  const [rest, setRest] = useState(false)
  const [busy, setBusy] = useState(false)
  const next = async () => {
    setBusy(true)
    const page = await load(items?.length ?? 0)
    setBusy(false)
    if (!page) return failed()
    setItems([...(items ?? []), ...page.items])
    setRest(page.more)
  }
  const start = useEffectEvent(next)
  useEffect(() => void start(), [])
  return { items, rest, busy, next }
}

function Transcript({ chat, back }: { chat: { id: string; title: string }; back: () => void }) {
  const { items, rest, busy, next } = usePages(async offset => {
    const page = await answer(readTranscript({ id: chat.id, offset }))
    return page && { items: page.messages, more: page.more }
  })
  return (
    <>
      <div className="flex items-center gap-1">
        <button className={iconButton + ' -ml-3'} aria-label="back to chats" onClick={back}>
          <ArrowLeft size={18} />
        </button>
        <p className="min-w-0 truncate font-medium">{chat.title}</p>
      </div>
      {!items && <Bones of="messages" widths={[60, 92, 84]} />}
      <div className="space-y-3">
        {items?.map(message => (
          <div
            key={message.id}
            className={
              message.role === 'user'
                ? 'ml-8 rounded-2xl bg-secondary px-4 py-2.5'
                : 'whitespace-pre-wrap text-muted-foreground'
            }
          >
            {message.content || 'no text'}
          </div>
        ))}
      </div>
      {rest && (
        <button className={more} disabled={busy} onClick={() => void next()}>
          <Busy on={busy}>show more</Busy>
        </button>
      )}
    </>
  )
}

function Chats({ person, back }: { person: PersonDetail; back: () => void }) {
  const [open, setOpen] = useState<{ id: string; title: string }>()
  const { items, rest, busy, next } = usePages(async offset => {
    const page = await answer(readPersonChats({ id: person.id, offset }))
    return page && { items: page.chats, more: page.more }
  })
  if (open) return <Transcript chat={open} back={() => setOpen(undefined)} />
  return (
    <>
      <button className={iconButton + ' -ml-3'} aria-label="back to person" onClick={back}>
        <ArrowLeft size={18} />
      </button>
      {!items && <Bones of="chats" widths={[72, 58, 81]} />}
      <div>
        {items?.map(({ id, title, at }) => (
          <button
            key={id}
            className={row + ' justify-between hover:text-primary'}
            onClick={() => setOpen({ id, title })}
          >
            <span className="min-w-0 truncate">{title}</span>
            <span className="shrink-0 font-normal text-muted-foreground">{dayName(at)}</span>
          </button>
        ))}
        {items?.length === 0 && <p className="text-muted-foreground">no chats</p>}
      </div>
      {rest && (
        <button className={more} disabled={busy} onClick={() => void next()}>
          <Busy on={busy}>show more</Busy>
        </button>
      )}
    </>
  )
}

function Person({
  id,
  self,
  changed,
}: {
  id: string
  self: boolean
  changed: (paused: boolean) => void
}) {
  const [person, setPerson] = useState<PersonDetail | null>()
  const [chats, setChats] = useState(false)
  const load = useEffectEvent(async () => setPerson(await answer(openPerson(id))))
  useEffect(() => void load(), [])
  async function act(request: Promise<Result<unknown>>, message: string) {
    if (!(await request).ok) throw new Error('not done')
    toast(message)
    setPerson((await answer(openPerson(id))) ?? person)
  }
  if (person === undefined) return <Bones of="person" widths={[90, 84, 92, 78, 88]} />
  if (!person) return <p>could not load this person.</p>
  if (chats) return <Chats person={person} back={() => setChats(false)} />
  const { left } = person
  return (
    <>
      <dl>
        <Fact name="email">{person.email ?? 'none'}</Fact>
        <Fact name="joined">{dayName(person.joined)}</Fact>
        <Fact name="last here">{person.last ? dayName(person.last) : 'not this month'}</Fact>
        <Fact name="replies this month">{full(person.replies)}</Fact>
        <Fact name="tokens this month">{short(person.tokens)}</Fact>
        {left && (
          <Fact name="messages left today">
            {full(left.day)} of {full(left.perDay)}
          </Fact>
        )}
        <Fact name="VTOP">{person.vtop === 'none' ? 'not linked' : person.vtop}</Fact>
        <Fact name="two-step sign-in">{person.twoStep ? 'on' : 'off'}</Fact>
        <Fact name="signed in on">
          {full(person.devices)} {person.devices === 1 ? 'device' : 'devices'}
        </Fact>
      </dl>
      <div>
        <Entry onClick={() => setChats(true)}>read chats ({full(person.chats)})</Entry>
        <Entry
          onClick={() =>
            void act(resetUserLimits(person.id), 'their limits start over').catch(failed)
          }
        >
          reset today’s limits
        </Entry>
        {!self && (
          <>
            <Confirm
              label="sign out everywhere"
              action={() => act(signOutPerson(person.id), 'signed out everywhere')}
            >
              they will have to sign in again on every device.
            </Confirm>
            {person.paused ? (
              <Entry
                onClick={() =>
                  void act(pausePerson({ id: person.id, paused: false }), 'they can send again')
                    .then(() => changed(false))
                    .catch(failed)
                }
              >
                let them send again
              </Entry>
            ) : (
              <Confirm
                label="pause this person"
                action={() =>
                  act(pausePerson({ id: person.id, paused: true }), 'paused').then(() =>
                    changed(true)
                  )
                }
              >
                they can still sign in and read, but not send messages or files.
              </Confirm>
            )}
          </>
        )}
      </div>
    </>
  )
}

export function People({ first, self }: { first: Found; self: string }) {
  const [query, setQuery] = useState('')
  const [found, setFound] = useState(first)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<PersonRow>()
  const latest = useRef(0)

  async function search(q: string, offset = 0) {
    const turn = ++latest.current
    setBusy(true)
    const page = await answer(searchPeople({ q, offset }))
    if (turn !== latest.current) return
    setBusy(false)
    if (!page) return failed()
    setFound(offset ? { people: [...found.people, ...page.people], more: page.more } : page)
  }
  const type = useEffectEvent((q: string) => void search(q))
  const typed = useRef(false)
  useEffect(() => {
    if (!typed.current) return
    const timer = setTimeout(() => type(query), 250)
    return () => clearTimeout(timer)
  }, [query])

  return (
    <>
      <label className="relative mb-4 block">
        <span className="sr-only">name or email</span>
        <input
          type="search"
          value={query}
          placeholder="name or email"
          className="h-14 w-full rounded-[22px] bg-popover pl-5 pr-14 text-lg font-light shadow-lift placeholder:text-muted-foreground"
          onChange={event => {
            typed.current = true
            setQuery(event.target.value)
          }}
        />
        <Search
          size={19}
          aria-hidden
          className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 text-muted-foreground"
        />
      </label>
      <div className={card} aria-busy={busy}>
        {found.people.map(person => (
          <button
            key={person.id}
            className={row + ' justify-between transition-colors hover:text-primary'}
            onClick={() => setOpen(person)}
          >
            <span className="min-w-0">
              <span className="block truncate">{person.name || person.email || 'no name'}</span>
              {person.name && (
                <span className="block truncate text-sm font-normal text-muted-foreground">
                  {person.email}
                </span>
              )}
            </span>
            <span className="shrink-0 text-right text-sm font-normal text-muted-foreground">
              {person.paused ? (
                <span className="text-destructive">paused</span>
              ) : person.replies ? (
                `${full(person.replies)} ${person.replies === 1 ? 'reply' : 'replies'}`
              ) : (
                `joined ${dayName(person.joined)}`
              )}
            </span>
          </button>
        ))}
        {!found.people.length && <p className="py-4 text-muted-foreground">nobody by that name</p>}
        {found.more && (
          <button
            className={more}
            disabled={busy}
            onClick={() => void search(query, found.people.length)}
          >
            <Busy on={busy}>show more</Busy>
          </button>
        )}
      </div>
      {open && (
        <Sheet title={open.name || open.email || 'no name'} close={() => setOpen(undefined)}>
          <Person
            id={open.id}
            self={open.id === self}
            changed={paused =>
              setFound(found => ({
                ...found,
                people: found.people.map(row => (row.id === open.id ? { ...row, paused } : row)),
              }))
            }
          />
        </Sheet>
      )}
    </>
  )
}
