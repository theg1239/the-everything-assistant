'use client'

import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import {
  Pause,
  Play,
  Repeat,
  RepeatOne,
  Shuffle,
  SkipBack,
  SkipForward,
  X,
} from '@/components/icons'
import { useLayerHistory } from '@/components/settings/controls'
import { useSidebar } from '@/contexts/sidebar-context'
import { useMediaQuery } from '@/hooks/use-media-query'
import { controls, useNowPlaying } from '@/lib/listen/now-playing'
import { useLyrics } from '@/lib/listen/lyrics'
import { clock, useMiniPlayerStore, usePlayhead, type Loop } from '@/lib/stores/useMiniPlayerStore'
import { cn } from '@/lib/utils'
import { RoomStrip } from './room'
import { Screen } from './screen'
import { Queue, Songs } from './songs'

function Timeline() {
  const { song, offline } = useNowPlaying()
  const { time, length } = usePlayhead()
  const [held, hold] = useState<number>()
  const total = song ? length : 0
  const at = song ? (held ?? Math.min(time, total || time)) : 0
  const disabled = !song || !total || offline
  function release() {
    if (held !== undefined && !disabled) controls.seek(held)
    hold(undefined)
  }
  return (
    <div>
      <input
        type="range"
        aria-label="position in song"
        aria-valuetext={`${clock(at)} of ${clock(total)}`}
        className="song-time block h-7 w-full cursor-pointer bg-transparent accent-primary disabled:cursor-default"
        style={{ '--at': total ? at / total : 0 } as CSSProperties}
        min={0}
        max={total || 1}
        step={1}
        value={total ? at : 0}
        disabled={disabled}
        onChange={event => hold(event.currentTarget.valueAsNumber)}
        onPointerUp={release}
        onKeyUp={release}
        onBlur={release}
      />
      <div aria-hidden className="flex justify-between text-xs tabular-nums text-muted-foreground">
        <span>{clock(at)}</span>
        <span>{total ? clock(total) : ''}</span>
      </div>
    </div>
  )
}

function Control({
  label,
  on,
  big,
  children,
  ...props
}: {
  label: string
  on?: boolean
  big?: boolean
  children: ReactNode
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={on}
      className={cn(
        'grid size-11 place-items-center rounded-full transition-colors duration-150 active:scale-[.96] disabled:opacity-40',
        big
          ? 'mx-1 size-14 bg-primary text-primary-foreground hover:bg-primary/90'
          : 'hover:bg-secondary',
        !big && (on ? 'text-primary' : on === false ? 'text-muted-foreground' : 'text-foreground')
      )}
      {...props}
    >
      {children}
    </button>
  )
}

const after: Record<Loop, Loop> = { none: 'all', all: 'current', current: 'none' }
const repeats: Record<Loop, string> = {
  none: 'repeat is off',
  all: 'repeating every song',
  current: 'repeating this song',
}

function Controls() {
  const { song, playing, together, offline } = useNowPlaying()
  const { loop, isShuffled, setLoop, toggleShuffle, previousTrack } = useMiniPlayerStore()
  return (
    <div className="flex items-center justify-center">
      {together ? (
        <span className="w-11" />
      ) : (
        <>
          <Control label="shuffle" on={isShuffled} onClick={toggleShuffle}>
            <Shuffle size={19} />
          </Control>
          <Control label="previous song" disabled={!song} onClick={previousTrack}>
            <SkipBack size={22} />
          </Control>
        </>
      )}
      <Control
        big
        label={playing ? 'pause' : 'play'}
        disabled={!song || offline}
        onClick={() => controls.play()}
      >
        {playing ? <Pause size={26} /> : <Play size={26} />}
      </Control>
      <Control label="next song" disabled={!song || offline} onClick={controls.next}>
        <SkipForward size={22} />
      </Control>
      {!together && (
        <Control label={repeats[loop]} on={loop !== 'none'} onClick={() => setLoop(after[loop])}>
          {loop === 'current' ? <RepeatOne size={19} /> : <Repeat size={19} />}
        </Control>
      )}
    </div>
  )
}

function Lyrics() {
  const { song, offline } = useNowPlaying()
  const { data = [], isPending, isError } = useLyrics(song)
  const timed = data[0]?.at !== undefined
  const line = usePlayhead(({ time }) =>
    timed ? data.findLastIndex(item => item.at! <= time + 0.3) : -1
  )
  const current = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const node = current.current
    const list = node?.closest('[data-scroll]')
    if (!node || !list) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    list.scrollTo({
      top: node.offsetTop - list.clientHeight / 3,
      behavior: still ? 'auto' : 'smooth',
    })
  }, [line])
  if (!data.length)
    return (
      <p role="status" className="px-1 py-6 text-sm text-muted-foreground">
        {song && isPending
          ? 'finding the words'
          : isError
            ? 'could not load lyrics'
            : 'no lyrics for this one'}
      </p>
    )
  return (
    <div className="grid gap-1 py-2 text-[1.0625rem] leading-snug">
      {data.map(({ at, words }, i) =>
        at === undefined ? (
          <p key={i} className="px-1">
            {words}
          </p>
        ) : (
          <button
            key={i}
            type="button"
            disabled={offline}
            ref={i === line ? current : undefined}
            aria-current={i === line || undefined}
            className="rounded-lg px-1 py-1 text-left text-muted-foreground transition-colors duration-200 hover:text-foreground aria-[current]:text-primary disabled:opacity-60"
            onClick={() => controls.seek(at)}
          >
            {words}
          </button>
        )
      )}
    </div>
  )
}

function pull(close: () => void) {
  let from: { y: number; at: number } | undefined
  const sheet = (event: React.TouchEvent) =>
    (event.currentTarget as HTMLElement).closest<HTMLElement>('.music')!
  return {
    onTouchStart(event: React.TouchEvent) {
      from = { y: event.touches[0]!.clientY, at: event.timeStamp }
      sheet(event).style.transition = 'none'
    },
    onTouchMove(event: React.TouchEvent) {
      if (from)
        sheet(event).style.translate = `0 ${Math.max(0, event.touches[0]!.clientY - from.y)}px`
    },
    onTouchEnd(event: React.TouchEvent) {
      if (!from) return
      const far = event.changedTouches[0]!.clientY - from.y
      const speed = far / Math.max(1, event.timeStamp - from.at)
      sheet(event).style.transition = ''
      sheet(event).style.translate = ''
      if (far > 110 || speed > 0.5) close()
    },
  }
}

export default function Player() {
  const { open, setOpen, initializeLibrary } = useMiniPlayerStore()
  const { isOpen } = useSidebar()
  const phone = useMediaQuery('(max-width: 760px)')
  const short = useMediaQuery('(max-height: 740px)')
  const scrollSheet = phone && short
  const { song, together } = useNowPlaying()
  const [tab, setTab] = useState<'songs' | 'lyrics'>('songs')
  const shown = open && (phone || isOpen)
  const panel = useRef<HTMLElement>(null)
  const opener = useRef<Element>(null)
  const close = () => setOpen(false)
  useLayerHistory(phone && open ? 1 : 0, close, true)

  useEffect(() => void initializeLibrary(), [initializeLibrary])

  const moveFocus = useEffectEvent((into: boolean) => {
    if (into) {
      opener.current = document.activeElement
      panel.current?.focus({ preventScroll: true })
    } else if (panel.current?.contains(document.activeElement)) {
      if (opener.current instanceof HTMLElement) opener.current.focus({ preventScroll: true })
    }
  })
  useEffect(() => {
    moveFocus(shown)
    if (!shown) return
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) setOpen(false)
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [shown, setOpen])

  return (
    <>
      {phone && (
        <button
          type="button"
          aria-hidden
          tabIndex={-1}
          className="music-shade"
          data-open={shown || undefined}
          onClick={close}
        />
      )}
      <section
        ref={panel}
        role={phone ? 'dialog' : 'region'}
        aria-modal={phone || undefined}
        aria-label="music"
        tabIndex={-1}
        inert={!shown}
        className="music"
        data-open={shown || undefined}
      >
        <header
          className="flex min-h-12 shrink-0 items-center justify-between pl-1"
          {...(phone && pull(close))}
        >
          <h2 className="text-[1.375rem] tracking-[-.035em]">music</h2>
          <button type="button" className="chat-icon" aria-label="close music" onClick={close}>
            <X size={18} />
          </button>
        </header>
        <div
          data-scroll={scrollSheet || undefined}
          className={
            scrollSheet
              ? 'relative -mx-1 flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-1 pb-[max(1rem,env(safe-area-inset-bottom))] [scrollbar-width:none]'
              : 'flex min-h-0 flex-1 flex-col'
          }
        >
          <div className="music-now shrink-0">
            <Screen />
            <div className="grid shrink-0 grid-cols-[minmax(0,1fr)] gap-2 pb-2 pt-3">
              <div className="min-h-[2.875rem] px-1">
                <p className="truncate font-medium leading-snug" title={song?.title}>
                  {song?.title ?? (together ? 'the queue is empty' : 'nothing playing')}
                </p>
                <p className="truncate text-sm text-muted-foreground">{song?.artist}</p>
              </div>
              <Timeline />
              <Controls />
              <RoomStrip />
              <div role="group" aria-label="show" className="flex gap-4 px-1">
                {(['songs', 'lyrics'] as const).map(name => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={tab === name}
                    onClick={() => setTab(name)}
                    className="min-h-10 border-b-2 border-transparent text-sm text-muted-foreground transition-colors duration-150 aria-pressed:border-primary aria-pressed:text-foreground max-md:min-h-11"
                  >
                    {name === 'songs' && together ? 'queue' : name}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div
            data-scroll={!scrollSheet || undefined}
            className={
              scrollSheet
                ? 'shrink-0'
                : 'relative -mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 [scrollbar-width:none]'
            }
          >
            {tab === 'lyrics' ? (
              <Lyrics />
            ) : together ? (
              <Queue key={String(shown)} />
            ) : (
              <Songs key={String(shown)} />
            )}
          </div>
        </div>
      </section>
    </>
  )
}
