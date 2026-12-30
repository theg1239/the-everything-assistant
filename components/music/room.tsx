'use client'

import { useState, type ReactNode } from 'react'
import { useSession } from 'next-auth/react'
import { toast } from 'sonner'
import { User, Users } from '@/components/icons'
import { useFlags } from '@/contexts/flags-context'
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

const FACES = 6
const face = 'grid size-full place-items-center rounded-full border-2 border-sidebar bg-secondary'

/** Everyone as their photo. Point at one, or tap it, for the name. */
export function Faces({ people, big }: { people: Person[]; big?: boolean }) {
  const [broken, lose] = useState<string[]>([])
  const shown = people.slice(0, people.length > FACES ? FACES - 1 : FACES)
  const rest = people.slice(shown.length)
  return (
    <ul aria-label="listening" className={'flex shrink-0 ' + (big ? '-space-x-3' : '-space-x-2')}>
      {shown.map(({ id, name, image }) => (
        <Face key={id} name={name} big={big}>
          {image && !broken.includes(id) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image}
              alt=""
              referrerPolicy="no-referrer"
              className={face + ' object-cover'}
              onError={() => lose(ids => [...ids, id])}
            />
          ) : (
            <span className={face}>
              <User size={big ? 20 : 15} />
            </span>
          )}
        </Face>
      ))}
      {rest.length > 0 && (
        <Face name={rest.map(person => person.name).join(', ')} big={big}>
          <span className={face + ' text-xs tabular-nums'}>+{rest.length}</span>
        </Face>
      )}
    </ul>
  )
}

function Face({ name, big, children }: { name: string; big?: boolean; children: ReactNode }) {
  return (
    <li
      tabIndex={0}
      aria-label={name}
      className={
        'group relative cursor-default rounded-full transition-transform duration-150 hover:z-10 hover:-translate-y-0.5 focus:z-10 motion-reduce:transition-none ' +
        (big ? 'size-12' : 'size-8')
      }
    >
      {children}
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-[calc(100%+.375rem)] left-0 w-max max-w-[13rem] rounded-lg bg-foreground px-2.5 py-1 text-[.8125rem] leading-snug text-background opacity-0 transition-opacity duration-100 group-hover:opacity-100 group-focus:opacity-100"
      >
        {name}
      </span>
    </li>
  )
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
  const { rooms } = useFlags()
  if (!rooms && status === 'out') return null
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
      <div role="status" className="flex min-w-0 flex-1 items-center gap-3 text-sm">
        {others.length > 0 && <Faces people={others} />}
        {status === 'lost' ? (
          <span className="min-w-0 leading-tight">
            <span className="block">reconnecting</span>
            <span className="block text-xs text-muted-foreground">mute on video</span>
          </span>
        ) : (
          !others.length && 'only you so far'
        )}
      </div>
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
