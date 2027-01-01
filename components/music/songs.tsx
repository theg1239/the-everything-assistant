'use client'

import { useState, type ReactNode } from 'react'
import { useSession } from 'next-auth/react'
import { toast } from 'sonner'
import { Check, Ellipsis, Plus, Trash, X } from '@/components/icons'
import { Busy } from '@/components/ui/pending'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { Song } from '@/lib/listen/room'
import { useNowPlaying } from '@/lib/listen/now-playing'
import { tell, useRoom } from '@/lib/listen/use-room'
import { findSong, videoId } from '@/lib/listen/song'
import { songList, toSong, useMiniPlayerStore, type Track } from '@/lib/stores/useMiniPlayerStore'
import { plainName } from '@/lib/utils'
import { Bars } from './music-row'
import { Select } from '@/components/ui/select'
import { useGo } from '@/hooks/use-go'

const isLink = (text: string) => !!videoId(text) && /[./]/.test(text)
const stopTyping = () => {
  if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
}
const matches = (track: Track, text: string) =>
  `${track.title} ${track.artist ?? ''}`.toLowerCase().includes(text.trim().toLowerCase())

function AskForSong({ text }: { text: string }) {
  const go = useGo()
  const setOpen = useMiniPlayerStore(state => state.setOpen)
  const song = text.trim()
  function ask() {
    try {
      sessionStorage.setItem('prefilled-query', 'play ' + song)
    } catch {}
    const leave = () => go('/')
    if (history.state?.spaceDepth) addEventListener('popstate', leave, { once: true })
    else leave()
    if (matchMedia('(max-width: 760px)').matches) setOpen(false)
  }
  return (
    <div className="px-2 py-3">
      <p role="status" className="text-sm text-muted-foreground">
        not in your songs
      </p>
      <button
        type="button"
        className="mt-3 flex min-h-11 max-w-full items-center rounded-xl bg-primary/10 px-4 text-sm font-medium text-primary transition-colors duration-150 hover:bg-primary/20"
        onClick={ask}
      >
        <span className="truncate">find “{song}”</span>
      </button>
    </div>
  )
}

function Field({
  text,
  onText,
  onLink,
}: {
  text: string
  onText: (text: string) => void
  onLink: (link: string) => Promise<unknown>
}) {
  const [busy, setBusy] = useState(false)
  const link = isLink(text)
  async function submit() {
    if (!link || busy) return
    setBusy(true)
    try {
      await onLink(text)
      onText('')
    } catch (error) {
      toast((error as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      className="sticky top-0 z-10 flex items-center rounded-xl bg-well pl-3 shadow-press"
      onSubmit={event => {
        event.preventDefault()
        if (link) void submit()
        else stopTyping()
      }}
    >
      <input
        type="search"
        aria-label="search songs or paste a youtube link"
        placeholder="search or paste a link"
        enterKeyHint={link ? 'go' : 'search'}
        autoComplete="off"
        value={text}
        onChange={event => onText(event.target.value)}
        className="min-h-10 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground focus-visible:!outline-none max-md:min-h-11 md:text-[.9375rem]"
      />
      {link ? (
        <button
          type="submit"
          disabled={busy}
          className="min-h-10 px-3 text-sm font-medium text-primary"
        >
          <Busy on={busy}>add</Busy>
        </button>
      ) : (
        text && (
          <button
            type="button"
            className="chat-icon"
            aria-label="clear search"
            onClick={() => onText('')}
          >
            <X size={16} />
          </button>
        )
      )}
    </form>
  )
}

function Row({
  song,
  note,
  on,
  onClick,
  label,
  children,
}: {
  song: Pick<Song, 'title' | 'artist'>
  note?: string
  on?: boolean
  onClick?: () => void
  label?: string
  children?: ReactNode
}) {
  const { playing } = useNowPlaying()
  return (
    <li className="song-row group flex items-center rounded-xl" aria-current={on || undefined}>
      <button
        type="button"
        aria-label={label}
        disabled={!onClick}
        onClick={onClick}
        className="flex min-h-[3.25rem] min-w-0 flex-1 items-center gap-2.5 rounded-xl py-1.5 pl-2 text-left group-aria-[current]:only:pr-3"
      >
        <span className="min-w-0 flex-1">
          <span className={'block truncate text-[.9375rem] ' + (on ? 'text-primary' : '')}>
            {song.title}
          </span>
          <span className="block truncate text-[.8125rem] text-muted-foreground">
            {note ?? song.artist}
          </span>
        </span>
        {on && <Bars on={playing} />}
      </button>
      {children}
    </li>
  )
}

const action = 'history-action'

function More({ track }: { track: Track }) {
  const { playlists, togglePlaylistTrack, createPlaylist, removeTrack } = useMiniPlayerStore()
  const [name, setName] = useState('')
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className="chat-icon song-more" aria-label={'more for ' + track.title}>
          <Ellipsis size={18} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="z-[80] grid w-60 grid-cols-[minmax(0,1fr)] p-1.5">
        {playlists.map(list => {
          const has = list.trackIds.includes(track.id)
          return (
            <button
              key={list.id}
              className={action}
              aria-pressed={has}
              onClick={() => togglePlaylistTrack(track.id, list.id)}
            >
              <span className="min-w-0 flex-1 truncate">{list.name}</span>
              <Check size={16} className={has ? 'text-primary' : 'invisible'} />
            </button>
          )
        })}
        <form
          className="flex items-center overflow-hidden rounded-xl pl-2.5 focus-within:bg-well"
          onSubmit={event => {
            event.preventDefault()
            if (name.trim()) createPlaylist(name.trim().slice(0, 40), track.id)
            setName('')
          }}
        >
          <Plus size={16} className="shrink-0 text-muted-foreground" />
          <input
            aria-label="new playlist"
            placeholder="new playlist"
            maxLength={40}
            value={name}
            onChange={event => setName(event.target.value)}
            className="min-h-11 min-w-0 flex-1 bg-transparent px-3 text-base outline-none placeholder:text-muted-foreground focus-visible:!outline-none md:text-[.9375rem]"
          />
        </form>
        <button className={action + ' text-destructive'} onClick={() => removeTrack(track.id)}>
          <Trash size={16} />
          remove song
        </button>
      </PopoverContent>
    </Popover>
  )
}

export function Songs() {
  const player = useMiniPlayerStore()
  const [text, setText] = useState('')
  const { playlists, activePlaylistId, currentId, selectPlaylist, deletePlaylist } = player
  const queued = player.upNext.flatMap(id => {
    const track = player.tracks.find(item => item.id === id)
    return track && track.id !== currentId && (isLink(text) || matches(track, text)) ? [track] : []
  })
  const play = (id: string) => {
    player.playTrack(id)
    setText('')
    stopTyping()
  }
  const queuedIds = new Set(queued.map(track => track.id))
  const shown = songList(player).filter(
    track => !queuedIds.has(track.id) && (isLink(text) || matches(track, text))
  )
  return (
    <>
      <Field
        text={text}
        onText={setText}
        onLink={async link => player.playSong(await findSong(link))}
      />
      {playlists.length > 0 && (
        <div className="flex items-center pt-1">
          <Select
            label="playlist"
            value={activePlaylistId ?? ''}
            onChange={id => selectPlaylist(id || null)}
            className="mr-auto pl-1 text-muted-foreground"
            options={[
              { value: '', label: 'all songs' },
              ...playlists.map(list => ({ value: list.id, label: list.name })),
            ]}
          />
          {activePlaylistId && (
            <button
              className="chat-icon"
              aria-label="delete playlist"
              title="delete playlist"
              onClick={() => deletePlaylist(activePlaylistId)}
            >
              <Trash size={16} />
            </button>
          )}
        </div>
      )}
      {queued.length > 0 && (
        <div className="pt-2">
          <h3 className="px-2 pb-1 text-[.8125rem] font-normal text-muted-foreground">up next</h3>
          <ul>
            {queued.map(track => (
              <Row key={track.id} song={track} onClick={() => play(track.id)}>
                <More track={track} />
              </Row>
            ))}
          </ul>
        </div>
      )}
      {shown.length > 0 && (
        <ul className="py-1">
          {shown.map(track => (
            <Row
              key={track.id}
              song={track}
              on={track.id === currentId}
              onClick={() => play(track.id)}
            >
              <More track={track} />
            </Row>
          ))}
        </ul>
      )}
      {!queued.length && !shown.length && !isLink(text) && (
        <>
          {text.trim() ? (
            <AskForSong text={text} />
          ) : (
            <p role="status" className="px-2 py-3 text-sm text-muted-foreground">
              no songs yet
            </p>
          )}
        </>
      )}
    </>
  )
}

export function Queue() {
  const room = useRoom(state => state.room)
  const offline = useRoom(state => state.status !== 'in')
  const tracks = useMiniPlayerStore(state => state.tracks)
  const { data: session } = useSession()
  const [text, setText] = useState('')
  const name = plainName(session?.user?.name)
  const add = (song: Song | null) => {
    if (offline) throw new Error('reconnecting')
    if (song) tell({ do: 'add', song }, name)
  }
  const searching = text.trim() && !isLink(text)
  const found = searching ? tracks.filter(track => matches(track, text)).slice(0, 20) : []
  const waiting = new Set([
    room?.current?.id,
    ...(room?.queue ?? []).flatMap(s => (s.by ? s.id : [])),
  ])
  return (
    <>
      <Field text={text} onText={setText} onLink={async link => add(await findSong(link))} />
      {searching ? (
        <ul className="py-1">
          {found.map(track => {
            const song = toSong(track)
            const has = !!song && waiting.has(song.id)
            return (
              <Row
                key={track.id}
                song={track}
                label={(has ? 'already in the queue: ' : 'add ') + track.title}
                onClick={
                  has || offline
                    ? undefined
                    : () => {
                        add(song)
                        setText('')
                        stopTyping()
                      }
                }
              >
                <span aria-hidden className="chat-icon">
                  {has ? <Check size={18} /> : <Plus size={18} />}
                </span>
              </Row>
            )
          })}
          {!found.length && (
            <li>
              <AskForSong text={text} />
            </li>
          )}
        </ul>
      ) : (
        <ul className="py-1">
          {room?.current && <Row song={room.current} on />}
          {room?.queue.map(song => (
            <Row
              key={song.key}
              song={song}
              note={song.by && 'added by ' + (song.by === name ? 'you' : song.by)}
              onClick={offline ? undefined : () => tell({ do: 'pick', key: song.key })}
            >
              <button
                className="chat-icon song-more disabled:opacity-40"
                aria-label={'remove ' + song.title}
                disabled={offline}
                onClick={() => tell({ do: 'remove', key: song.key })}
              >
                <X size={16} />
              </button>
            </Row>
          ))}
        </ul>
      )}
    </>
  )
}
