'use client'

import { Pause, Play } from '@/components/icons'
import { controls, playSong, useNowPlaying } from '@/lib/listen/now-playing'
import type { Song } from '@/lib/listen/room'
import { Bars } from './music-row'

/** A song in an answer. It plays from here too, long after the answer was written. */
export function SongCard({ song }: { song: Song }) {
  const now = useNowPlaying()
  const on = now.song?.id === song.id
  const playing = on && now.playing
  return (
    <button
      type="button"
      aria-label={(playing ? 'pause ' : 'play ') + song.title}
      disabled={now.offline}
      onClick={() => (on ? controls.play() : playSong(song))}
      className="group flex w-full max-w-sm items-center gap-3 rounded-2xl bg-card p-2 pr-4 text-left shadow-press transition-transform duration-150 active:scale-[.985] disabled:opacity-50"
    >
      <span className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-xl bg-well">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`https://i.ytimg.com/vi/${song.id}/mqdefault.jpg`}
          alt=""
          className="size-full object-cover"
        />
        <span className="absolute inset-0 grid place-items-center bg-black/25 text-white [filter:drop-shadow(0_1px_4px_rgb(0_0_0/.7))]">
          {playing ? <Pause size={24} /> : <Play size={24} />}
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[.9375rem] leading-snug">{song.title}</span>
        <span className="block truncate text-sm text-muted-foreground">{song.artist}</span>
      </span>
      {on && <Bars on={playing} />}
    </button>
  )
}
