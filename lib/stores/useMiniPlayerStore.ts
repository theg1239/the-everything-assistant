import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { nanoid } from 'nanoid'
import * as z from 'zod'
import type { Song } from '@/lib/listen/room'
import { videoId, watch } from '@/lib/listen/song'

const trackSchema = z.object({
  id: z.string(),
  url: z.string(),
  title: z.string(),
  artist: z.string().optional(),
  album: z.string().optional(),
})
export type Track = z.infer<typeof trackSchema>
const playlistSchema = z.object({ id: z.string(), name: z.string(), trackIds: z.array(z.string()) })
export type Playlist = z.infer<typeof playlistSchema>
export type Loop = 'none' | 'all' | 'current'

/** What a visit leaves behind. Everything else starts fresh. */
const savedSchema = z
  .object({
    enabled: z.boolean(),
    tracks: z.array(trackSchema),
    playlists: z.array(playlistSchema),
    activePlaylistId: z.string().nullable(),
    currentId: z.string().nullable(),
    loop: z.enum(['none', 'all', 'current']),
    isShuffled: z.boolean(),
    upNext: z.array(z.string()),
    position: z.number().min(0),
  })
  .partial()

export interface MiniPlayerState extends Required<z.infer<typeof savedSchema>> {
  isPlaying: boolean
  /** The player exists from the first time it is wanted, so nobody else downloads it. */
  active: boolean
  open: boolean
  /** Bumped on each explicit play/track change, so replaying the same song restarts from 0:00. */
  playCount: number
  /** Songs played before this one, newest last. */
  played: string[]
  setEnabled: (enabled: boolean) => void
  setOpen: (open: boolean) => void
  setIsPlaying: (playing: boolean) => void
  setPosition: (position: number) => void
  toggleShuffle: () => void
  setLoop: (loop: Loop) => void
  initializeLibrary: () => Promise<void>
  nextTrack: () => void
  previousTrack: () => void
  /** The song ran out. Moves on, or stops at the end of a list that does not repeat. */
  finishTrack: () => void
  /** Plays any song, and keeps it in the list. */
  playSong: (song: Song) => void
  /** Plays a song after this one, or right away when there is no music yet. */
  queueSong: (song: Song) => void
  removeTrack: (id: string) => void
  playTrack: (id: string) => void
  createPlaylist: (name: string, trackId: string) => void
  deletePlaylist: (id: string) => void
  selectPlaylist: (id: string | null) => void
  togglePlaylistTrack: (trackId: string, playlistId: string) => void
}

export function toSong({ id, url, title, artist }: Track): Song | null {
  const video = videoId(url) ?? videoId(id)
  return video ? { id: video, title, artist } : null
}

async function starterTracks(): Promise<Track[]> {
  try {
    const { videos } = z
      .object({ videos: z.array(trackSchema) })
      .parse(await (await fetch('/data/songs.json')).json())
    return videos
  } catch (error) {
    console.error('Could not load the starter songs', error)
    return []
  }
}

/** The songs being played from: the chosen playlist, or everything. */
export function songList({
  tracks,
  playlists,
  activePlaylistId,
}: Pick<MiniPlayerState, 'tracks' | 'playlists' | 'activePlaylistId'>): Track[] {
  const list = playlists.find(item => item.id === activePlaylistId)
  return list ? list.trackIds.flatMap(id => tracks.find(track => track.id === id) ?? []) : tracks
}

export const currentTrack = (state: MiniPlayerState) =>
  state.tracks.find(track => track.id === state.currentId) ?? null

function step(state: MiniPlayerState, by: 1 | -1) {
  const songs = songList(state)
  const at = songs.findIndex(track => track.id === state.currentId)
  if (state.isShuffled && by > 0) {
    // Songs heard lately wait until the rest have had a turn.
    const recent = new Set([
      ...state.played.slice(1 - Math.ceil(songs.length / 2)),
      state.currentId,
    ])
    const fresh = songs.filter(track => !recent.has(track.id))
    const from = fresh.length ? fresh : songs
    return from[Math.floor(Math.random() * from.length)]
  }
  return songs[(at + by + songs.length) % songs.length]
}

/** The list with a song in it, and the name the list knows it by. */
function withSong(state: MiniPlayerState, song: Song) {
  const known = state.tracks.find(track => toSong(track)?.id === song.id)
  return {
    id: known?.id ?? song.id,
    tracks: known ? state.tracks : [{ ...song, url: watch(song.id) }, ...state.tracks],
  }
}

const goTo = (state: MiniPlayerState, id: string): Partial<MiniPlayerState> => ({
  currentId: id,
  isPlaying: true,
  active: true,
  position: 0,
  playCount: state.playCount + 1,
  played:
    state.currentId && state.currentId !== id
      ? [...state.played, state.currentId].slice(-50)
      : state.played,
  upNext: state.upNext.filter(next => next !== id),
})

export const savedPlayerState = (state: MiniPlayerState) => savedSchema.parse(state)

export function restorePlayerState(state: MiniPlayerState | undefined) {
  if (!state) return
  const valid = new Set(state.tracks.map(track => track.id))
  const upNext = state.upNext.filter(id => valid.has(id) && id !== state.currentId)
  const hasCurrent = !!state.currentId && valid.has(state.currentId)
  const position = hasCurrent ? Math.max(0, state.position) : 0
  if (upNext.length !== state.upNext.length || position !== state.position)
    useMiniPlayerStore.setState({ upNext, position })
  if (hasCurrent && position > 0) usePlayhead.setState({ time: position, length: 0 })
}

export const useMiniPlayerStore = create<MiniPlayerState>()(
  persist(
    (set, get) => ({
      enabled: true,
      tracks: [],
      playlists: [],
      activePlaylistId: null,
      currentId: null,
      isPlaying: false,
      active: false,
      open: false,
      playCount: 0,
      loop: 'all',
      isShuffled: true,
      played: [],
      upNext: [],
      position: 0,
      setEnabled: enabled =>
        set(enabled ? { enabled } : { enabled, isPlaying: false, active: false, open: false }),
      setOpen: open => set(state => ({ open, active: state.active || open })),
      setIsPlaying: isPlaying => set(state => ({ isPlaying, active: state.active || isPlaying })),
      setPosition: position =>
        set(state => {
          const next = Number.isFinite(position) ? Math.max(0, Math.floor(position)) : 0
          return next === state.position ? state : { position: next }
        }),
      toggleShuffle: () => set(state => ({ isShuffled: !state.isShuffled })),
      setLoop: loop => set({ loop }),
      initializeLibrary: async () => {
        if (!get().tracks.length) {
          const starters = await starterTracks()
          set(state => (state.tracks.length ? state : { tracks: starters }))
        }
        set(state =>
          currentTrack(state) ? state : { currentId: songList(state)[0]?.id ?? state.tracks[0]?.id }
        )
      },
      nextTrack: () =>
        set(state => {
          const queued = state.upNext.find(next => state.tracks.some(track => track.id === next))
          const id = queued ?? step(state, 1)?.id
          return id ? goTo(state, id) : state
        }),
      previousTrack: () =>
        set(state => {
          const back = state.played.findLast(id => state.tracks.some(track => track.id === id))
          const id = back ?? step(state, -1)?.id
          if (!id) return state
          const played = back ? state.played.slice(0, state.played.lastIndexOf(back)) : []
          return { ...goTo(state, id), played }
        }),
      finishTrack: () => {
        const state = get()
        const last = songList(state).at(-1)?.id === state.currentId
        if (state.upNext.length || state.loop === 'all') state.nextTrack()
        else if (state.loop === 'none') {
          if (last && !state.isShuffled) set({ isPlaying: false, position: 0 })
          else state.nextTrack()
        }
      },
      playSong: song =>
        set(state => {
          const { id, tracks } = withSong(state, song)
          const listed = songList(state).some(track => track.id === id)
          return {
            ...goTo(state, id),
            tracks,
            activePlaylistId: listed ? state.activePlaylistId : null,
          }
        }),
      queueSong: song => {
        const state = get()
        if (!state.active) return state.playSong(song)
        const { id, tracks } = withSong(state, song)
        if (id !== state.currentId)
          set({ tracks, upNext: [...state.upNext.filter(next => next !== id), id] })
      },
      removeTrack: id =>
        set(state => {
          const tracks = state.tracks.filter(track => track.id !== id)
          const remaining = state.upNext.filter(next => next !== id)
          const playlists = state.playlists.map(list => ({
            ...list,
            trackIds: list.trackIds.filter(item => item !== id),
          }))
          const played = state.played.filter(item => item !== id)
          if (state.currentId !== id) return { tracks, upNext: remaining, playlists, played }
          const queued = remaining.find(next => tracks.some(track => track.id === next))
          const fallback = step(state, 1)
          const nextId = queued ?? (fallback?.id === id ? null : (fallback?.id ?? null))
          return {
            tracks,
            playlists,
            played,
            upNext: nextId ? remaining.filter(next => next !== nextId) : remaining,
            currentId: nextId,
            position: 0,
            ...(nextId ? { playCount: state.playCount + 1 } : { isPlaying: false }),
          }
        }),
      playTrack: id =>
        set(state => (state.tracks.some(track => track.id === id) ? goTo(state, id) : state)),
      createPlaylist: (name, trackId) =>
        set(state => ({
          playlists: [...state.playlists, { id: nanoid(8), name, trackIds: [trackId] }],
        })),
      deletePlaylist: id =>
        set(state => ({
          playlists: state.playlists.filter(list => list.id !== id),
          activePlaylistId: state.activePlaylistId === id ? null : state.activePlaylistId,
        })),
      selectPlaylist: activePlaylistId => set({ activePlaylistId }),
      togglePlaylistTrack: (trackId, playlistId) =>
        set(state => ({
          playlists: state.playlists.map(list =>
            list.id !== playlistId
              ? list
              : {
                  ...list,
                  trackIds: list.trackIds.includes(trackId)
                    ? list.trackIds.filter(id => id !== trackId)
                    : [...list.trackIds, trackId],
                }
          ),
        })),
    }),
    {
      name: 'mini-player-store',
      version: 1,
      partialize: savedPlayerState,
      onRehydrateStorage: () => restorePlayerState,
      /** Version 0 kept the current song by its place in the list, and two switches for repeat. */
      migrate: saved => {
        const parsed = savedSchema.safeParse(saved)
        if (!parsed.success) return {}
        const old = z
          .object({ currentIndex: z.number(), loopAll: z.boolean(), loopCurrent: z.boolean() })
          .partial()
          .safeParse(saved)
        const { currentIndex = 0, loopAll = true, loopCurrent } = old.data ?? {}
        return {
          ...parsed.data,
          currentId: parsed.data.tracks?.[currentIndex]?.id ?? null,
          loop: loopCurrent ? 'current' : loopAll ? 'all' : 'none',
        }
      },
    }
  )
)

/** Seconds into the song. Apart from the player's state, so a tick redraws only what shows time. */
export const usePlayhead = create<{ time: number; length: number }>()(() => ({
  time: 0,
  length: 0,
}))

export const clock = (seconds: number) => {
  const whole = Math.max(0, Math.floor(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}
