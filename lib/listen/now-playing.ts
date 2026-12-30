import type { MusicPlayerToolState } from '@/lib/music-player-tool'
import {
  clock,
  currentTrack,
  songList,
  toSong,
  useMiniPlayerStore,
  usePlayhead,
} from '@/lib/stores/useMiniPlayerStore'
import { tell, useRoom } from './use-room'

const inRoom = () => useRoom.getState().status !== 'out'

/** The song on now: the room's while in one, otherwise your own. */
export function useNowPlaying() {
  const track = useMiniPlayerStore(currentTrack)
  const playing = useMiniPlayerStore(state => state.isPlaying)
  const room = useRoom(state => state.room)
  const together = useRoom(state => state.status !== 'out')
  return together
    ? { song: room?.current, playing: !!room?.playing, together }
    : { song: (track && toSong(track)) ?? undefined, playing, together }
}

/** One set of controls. In a room they move everyone. */
export const controls = {
  play(on?: boolean) {
    if (inRoom()) {
      const playing = useRoom.getState().room?.playing
      return tell({ do: (on ?? !playing) ? 'play' : 'pause' })
    }
    const player = useMiniPlayerStore.getState()
    player.setIsPlaying(on ?? !player.isPlaying)
  },
  next() {
    const from = useRoom.getState().room?.current?.key
    if (!inRoom()) useMiniPlayerStore.getState().nextTrack()
    else if (from !== undefined) tell({ do: 'next', from })
  },
  seek(to: number) {
    usePlayhead.setState({ time: to })
    if (inRoom()) tell({ do: 'seek', to })
    else window.dispatchEvent(new CustomEvent('seek-song', { detail: to }))
  },
}

/** What the chat's music tool is told about the player. */
export function musicPlayerState(): MusicPlayerToolState {
  const player = useMiniPlayerStore.getState()
  const { room } = useRoom.getState()
  const { time, length } = usePlayhead.getState()
  const named = ({
    id,
    title,
    artist = 'Unknown Artist',
  }: {
    id: string
    title: string
    artist?: string
  }) => ({
    id,
    title,
    artist,
  })
  const songs = inRoom() ? (room?.queue ?? []) : songList(player)
  const current = inRoom() ? room?.current : currentTrack(player)
  const place = songs.findIndex(song => song.id === current?.id)
  return {
    isPlaying: inRoom() ? !!room?.playing : player.isPlaying,
    currentTrack: current ? named(current) : null,
    progress: clock(time),
    duration: clock(length),
    progressPercent: length ? Math.round((time / length) * 100) : 0,
    trackPosition: place < 0 ? null : `${place + 1}/${songs.length}`,
    loopMode: player.loop,
    shuffle: player.isShuffled,
    trackCount: songs.length,
    tracks: songs.slice(0, 20).map(named),
  }
}
