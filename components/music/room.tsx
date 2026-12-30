'use client'

import { useState } from 'react'
import { useSession } from 'next-auth/react'
import { toast } from 'sonner'
import { Users } from '@/components/icons'
import { Busy } from '@/components/ui/pending'
import type { Person } from '@/lib/listen/room'
import { leave, startListening, tell, useRoom } from '@/lib/listen/use-room'
import {
  currentTrack,
  songList,
  toSong,
  useMiniPlayerStore,
  usePlayhead,
} from '@/lib/stores/useMiniPlayerStore'

const quiet =
  'min-h-10 rounded-xl px-3 text-sm transition-colors duration-150 max-md:min-h-11 hover:bg-secondary'

/** The photos people signed in with. Whoever has none is only named. */
export function Faces({ people, big }: { people: Person[]; big?: boolean }) {
  const [broken, lose] = useState<string[]>([])
  const seen = people.filter(({ id, image }) => image && !broken.includes(id)).slice(0, big ? 8 : 4)
  if (!seen.length) return null
  return (
    <span aria-hidden className={'flex shrink-0 ' + (big ? '-space-x-3' : '-space-x-2')}>
      {seen.map(({ id, image }) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={id}
          src={image}
          alt=""
          referrerPolicy="no-referrer"
          className={
            'rounded-full border-2 border-sidebar object-cover ' + (big ? 'size-14' : 'size-8')
          }
          onError={() => lose(ids => [...ids, id])}
        />
      ))}
    </span>
  )
}

/** "Neha Iyer", "Neha Iyer and Dev", "Neha Iyer and 3 others". */
export function namesOf(people: Person[]) {
  const [first, second, ...rest] = people.map(person => person.name)
  if (!second) return first ?? ''
  return `${first} and ${rest.length ? `${rest.length + 1} others` : second}`
}

async function invite(code: string) {
  const url = `${location.origin}/listen/${code}`
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches)
      await navigator.share({ title: 'listen with me', url })
    else {
      await navigator.clipboard.writeText(url)
      toast('invite link copied')
    }
  } catch (error) {
    if ((error as Error).name !== 'AbortError') toast('invite link: ' + url)
  }
}

/** Starts from what is playing now, at the same moment, with the rest of the list behind it. */
async function start() {
  const player = useMiniPlayerStore.getState()
  const now = currentTrack(player)
  const { time } = usePlayhead.getState()
  const rest = songList(player).filter(track => track.id !== now?.id)
  if (player.isShuffled) rest.sort(() => Math.random() - 0.5)
  const songs = [...(now ? [now] : []), ...rest].flatMap(track => toSong(track) ?? [])
  if (!(await startListening(songs.slice(0, 100))))
    return void toast('couldn’t start a room. try again.')
  player.setIsPlaying(false)
  const stop = useRoom.subscribe(({ status }) => {
    if (status === 'joining') return
    stop()
    if (status === 'in' && time > 3) tell({ do: 'seek', to: time })
  })
}

export function RoomStrip() {
  const { status, code, people } = useRoom()
  const { data: session } = useSession()
  if (status === 'out' || (status === 'joining' && !people.length))
    return (
      <button
        type="button"
        disabled={status === 'joining'}
        aria-label="listen together"
        className="flex min-h-11 w-full items-center justify-center rounded-xl bg-primary/10 text-sm font-medium text-primary transition-colors duration-150 hover:bg-primary/20"
        onClick={() => void start()}
      >
        <Busy on={status === 'joining'}>
          <span className="flex items-center gap-2">
            <Users size={18} />
            listen together
          </span>
        </Busy>
      </button>
    )
  const others = people.filter(person => person.id !== session?.user?.id)
  return (
    <div className="flex min-h-11 items-center gap-2">
      <Faces people={others} />
      <p
        role="status"
        className="min-w-0 flex-1 truncate text-sm"
        title={others.map(person => person.name).join(', ')}
      >
        {status === 'lost' ? 'reconnecting' : others.length ? namesOf(others) : 'only you so far'}
      </p>
      <button
        type="button"
        className={quiet + ' font-medium text-primary'}
        onClick={() => void invite(code!)}
      >
        invite
      </button>
      <button type="button" className={quiet + ' -mr-2 text-muted-foreground'} onClick={leave}>
        leave
      </button>
    </div>
  )
}
