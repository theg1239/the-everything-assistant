'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CampusTower } from '@/components/campus-tower'
import { Busy } from '@/components/ui/pending'
import { useSidebar } from '@/contexts/sidebar-context'
import type { Glimpse, Song } from '@/lib/listen/room'
import { enter, useRoom, type Entry } from '@/lib/listen/use-room'
import { useMiniPlayerStore } from '@/lib/stores/useMiniPlayerStore'
import { Faces } from './room'

const problems: Record<Exclude<Entry, 'in'>, string> = {
  ended: 'this room has ended',
  full: 'this room is full',
  failed: 'couldn’t join. try again.',
}
const button = 'min-h-14 rounded-2xl px-9 text-[1.0625rem] font-medium'

/** The page behind an invite link. Joining needs a press, or the browser keeps the sound off. */
export function Invite({ code, room }: { code: string; room: Glimpse | null }) {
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

  if (!room || over)
    return (
      <>
        <div className="m-auto grid justify-items-center gap-7 px-6 text-center">
          <h1 className="text-balance text-[clamp(2rem,6vw,3.25rem)] font-light leading-tight tracking-[-0.04em]">
            {problems.ended}
          </h1>
          <button
            type="button"
            className={button + ' bg-primary text-primary-foreground'}
            onClick={() => router.push('/')}
          >
            back to chat
          </button>
        </div>
        <div
          aria-hidden
          className="pointer-events-none flex shrink-0 justify-center overflow-hidden"
        >
          <CampusTower className="h-[34dvh] w-auto max-w-none shrink-0 max-md:h-[24dvh]" />
        </div>
      </>
    )

  const { people, songs, playing } = room
  const [song] = songs
  return (
    <div className="m-auto grid w-full max-w-[68rem] items-center gap-x-16 gap-y-9 px-6 pb-[8dvh] pt-10 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:px-10">
      <Covers songs={songs} />
      <div>
        <div className="flex min-h-12 items-center gap-3 text-muted-foreground">
          {people.length > 0 && <Faces people={people} big />}
          {people.length ? 'listening now' : 'the room is waiting'}
          {playing && song && (
            <span aria-hidden className="song-bars" data-on>
              <i />
              <i />
              <i />
              <i />
            </span>
          )}
        </div>
        <h1 className="mt-4 text-balance text-[clamp(2.25rem,5vw,4rem)] font-light leading-[1.05] tracking-[-0.045em] [overflow-wrap:anywhere]">
          {song?.title ?? 'pick the first song'}
        </h1>
        {song?.artist && <p className="mt-3 text-lg text-muted-foreground">{song.artist}</p>}
        <button
          type="button"
          disabled={busy}
          className={button + ' mt-8 bg-primary text-primary-foreground'}
          onClick={() => void join()}
        >
          <Busy on={busy}>listen together</Busy>
        </button>
        <p role="alert" className="mt-3 min-h-5 text-sm text-destructive">
          {problem}
        </p>
      </div>
    </div>
  )
}

/** The song playing, with the next two waiting behind it. */
function Covers({ songs }: { songs: Song[] }) {
  return (
    <div aria-hidden className="relative mt-8 aspect-video">
      {songs
        .map(({ id }, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={id + i}
            src={`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`}
            alt=""
            // YouTube answers with a tiny grey picture when a video has no large cover.
            onLoad={event => {
              if (event.currentTarget.naturalWidth < 200)
                event.currentTarget.src = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`
            }}
            style={{ translate: `0 ${i * -7}%`, scale: 1 - i * 0.08, opacity: 1 - i * 0.4 }}
            className="absolute inset-0 size-full rounded-[28px] bg-well object-cover shadow-lift [transform-origin:50%_0]"
          />
        ))
        .reverse()}
    </div>
  )
}
