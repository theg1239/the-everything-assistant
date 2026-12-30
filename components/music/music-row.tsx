'use client'

import { Music, Pause, Play } from '@/components/icons'
import { useFlags } from '@/contexts/flags-context'
import { useSidebar } from '@/contexts/sidebar-context'
import { controls, useNowPlaying } from '@/lib/listen/now-playing'
import { useMiniPlayerStore } from '@/lib/stores/useMiniPlayerStore'

/** Four lit windows that rise and fall with the song. */
export const Bars = ({ on }: { on: boolean }) => (
  <span aria-hidden className="song-bars" data-on={on || undefined}>
    <i />
    <i />
    <i />
    <i />
  </span>
)

/** Music in the sidebar. Its row names the song once there is one. */
export function MusicRow({ onOpen }: { onOpen: () => void }) {
  const { music } = useFlags()
  const { enabled, active, setOpen } = useMiniPlayerStore()
  const { song, playing, offline } = useNowPlaying()
  if (!enabled || !music) return null
  const on = active && song
  return (
    <div className="flex min-w-0">
      <button
        className="history-action min-w-0 !w-auto !flex-1"
        onClick={() => {
          setOpen(true)
          onOpen()
        }}
      >
        {on ? <Bars on={playing} /> : <Music size={18} />}
        <span className="truncate">{on ? song.title : 'music'}</span>
      </button>
      {on && (
        <button
          className="chat-icon disabled:opacity-40"
          aria-label={playing ? 'pause' : 'play'}
          disabled={offline}
          onClick={() => controls.play()}
        >
          {playing ? <Pause size={18} /> : <Play size={18} />}
        </button>
      )}
    </div>
  )
}

/** The way back to the music while the sidebar is away. */
export function MusicMark() {
  const { music } = useFlags()
  const { enabled, active, setOpen } = useMiniPlayerStore()
  const { isOpen, setIsOpen } = useSidebar()
  const { song, playing } = useNowPlaying()
  if (!enabled || !music || !active || !song || isOpen) return null
  return (
    <button
      aria-label={'music, ' + song.title}
      title={song.title}
      onClick={() => {
        setOpen(true)
        if (matchMedia('(min-width: 761px)').matches) setIsOpen(true)
      }}
    >
      <Bars on={playing} />
    </button>
  )
}
