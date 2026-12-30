import { toast } from 'sonner'
import type { MusicPlayerToolState } from '@/lib/music-player-tool'
import {
  clock,
  currentTrack,
  songList,
  toSong,
  useMiniPlayerStore,
  usePlayhead,
  type Track,
} from '@/lib/stores/useMiniPlayerStore'
import type { Song } from './room'
import { tell, useRoom } from './use-room'

const inRoom = () => useRoom.getState().status !== 'out'

/** The song on now: the room's while in one, otherwise your own. */
export function useNowPlaying() {
  const track = useMiniPlayerStore(currentTrack)
  const playing = useMiniPlayerStore(state => state.isPlaying)
  const room = useRoom(state => state.room)
  const status = useRoom(state => state.status)
  const together = status !== 'out'
  return together
    ? { song: room?.current, playing: !!room?.playing, together, offline: status !== 'in' }
    : { song: (track && toSong(track)) ?? undefined, playing, together, offline: false }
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
    else {
      useMiniPlayerStore.getState().setPosition(to)
      window.dispatchEvent(new CustomEvent('seek-song', { detail: to }))
    }
  },
}

/** Plays any song. In a room, a song nobody queued yet waits its turn. */
export async function playSong(song: Song) {
  if (inRoom()) {
    const room = useRoom.getState().room
    if (room?.current?.id === song.id) {
      controls.seek(0)
      if (!room.playing) controls.play(true)
      return
    }
    const waiting = room?.queue.find(({ id }) => id === song.id)
    if (waiting) tell({ do: 'pick', key: waiting.key })
    else await queueSong(song)
    return
  }
  ;(await ready()).playSong(song)
}

export async function queueSong(song: Song) {
  if (inRoom()) {
    tell({ do: 'add', song })
    toast('added to the queue')
  } else (await ready()).queueSong(song)
}

/** Your own player, turned on and with its songs loaded. */
async function ready() {
  const player = useMiniPlayerStore.getState()
  player.setEnabled(true)
  await player.initializeLibrary()
  return player
}

/** What the chat's music tool is told about the player. */
export function musicPlayerState(): MusicPlayerToolState {
  const player = useMiniPlayerStore.getState()
  const { room } = useRoom.getState()
  const { time, length } = usePlayhead.getState()
  const named = ({ id, title, artist = 'Unknown Artist' }: Song) => ({ id, title, artist })
  const mine = (track: Track | null) => (track && toSong(track)) ?? undefined
  const songs = inRoom()
    ? (room?.queue ?? [])
    : songList(player).flatMap(track => mine(track) ?? [])
  const upNext = inRoom()
    ? (room?.queue ?? [])
    : player.upNext.flatMap(id => {
        const track = player.tracks.find(item => item.id === id)
        const song = track && track.id !== player.currentId ? mine(track) : undefined
        return song ? [song] : []
      })
  const current = inRoom() ? room?.current : mine(currentTrack(player))
  const place = songs.findIndex(song => song.id === current?.id)
  return {
    together: inRoom(),
    isPlaying: inRoom() ? !!room?.playing : player.isPlaying,
    currentTrack: current ? named(current) : null,
    progress: clock(time),
    duration: clock(length),
    progressPercent: length ? Math.round((time / length) * 100) : 0,
    trackPosition: place < 0 ? null : `${place + 1}/${songs.length}`,
    loopMode: player.loop,
    shuffle: player.isShuffled,
    trackCount: songs.length,
    tracks: songs.slice(0, 100).map(named),
    upNext: upNext.slice(0, 50).map(named),
  }
}
