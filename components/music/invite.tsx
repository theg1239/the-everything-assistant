'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Busy } from '@/components/ui/pending'
import { useSidebar } from '@/contexts/sidebar-context'
import type { Person, Song } from '@/lib/listen/room'
import { enter, useRoom, type Entry } from '@/lib/listen/use-room'
import { useMiniPlayerStore } from '@/lib/stores/useMiniPlayerStore'
import { Faces, namesOf } from './room'

const problems: Record<Exclude<Entry, 'in'>, string> = {
  ended: 'this room has ended',
  full: 'this room is full',
  failed: 'couldn’t join. try again.',
}
const button = 'min-h-12 rounded-2xl px-8 font-medium'

/** The page behind an invite link. Joining needs a press, or the browser keeps the sound off. */
export function Invite({
  code,
  room,
}: {
  code: string
  room: { people: Person[]; song?: Song } | null
}) {
  const router = useRouter()
  const { setIsOpen } = useSidebar()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(room ? '' : problems.ended)
  const already = useRoom(state => state.code === code && state.status === 'in')
  const over = problem === problems.ended

  async function join() {
    setBusy(true)
    useMiniPlayerStore.setState({ enabled: true, active: true, isPlaying: false })
    const result = already ? 'in' : await enter(code)
    setBusy(false)
    if (result !== 'in') return setProblem(problems[result])
    useMiniPlayerStore.getState().setOpen(true)
    if (matchMedia('(min-width: 761px)').matches) setIsOpen(true)
    router.push('/')
  }

  const people = room?.people ?? []
  return (
    <div className="m-auto grid w-full max-w-md justify-items-center gap-6 px-6 pb-[12dvh] text-center">
      {room && !over && <Faces people={room.people} big />}
      <h1 className="text-balance text-3xl font-light leading-tight tracking-tight">
        {over
          ? problem
          : people.length
            ? `${namesOf(people)} ${people.length > 1 ? 'are' : 'is'} listening`
            : 'the room is waiting'}
      </h1>
      {!over && room?.song && (
        <p className="text-balance text-muted-foreground">
          {room.song.title}
          {room.song.artist && <span className="block text-sm">{room.song.artist}</span>}
        </p>
      )}
      {over ? (
        <button type="button" className={button + ' bg-secondary'} onClick={() => router.push('/')}>
          back to chat
        </button>
      ) : (
        <button
          type="button"
          disabled={busy}
          className={button + ' bg-primary text-primary-foreground'}
          onClick={() => void join()}
        >
          <Busy on={busy}>listen together</Busy>
        </button>
      )}
      {problem && !over && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
    </div>
  )
}
