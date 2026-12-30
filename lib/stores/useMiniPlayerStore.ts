import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { nanoid } from 'nanoid'
import * as z from 'zod'
import type { Song } from '@/lib/listen/room'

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
  })
  .partial()

export interface MiniPlayerState extends Required<z.infer<typeof savedSchema>> {
  isPlaying: boolean
  /** The player exists from the first time it is wanted, so nobody else downloads it. */
  active: boolean
  open: boolean
  /** Songs played before this one, newest last. */
  played: string[]
  setEnabled: (enabled: boolean) => void
  setOpen: (open: boolean) => void
  setIsPlaying: (playing: boolean) => void
  toggleShuffle: () => void
  setLoop: (loop: Loop) => void
  initializeLibrary: () => Promise<void>
  nextTrack: () => void
  previousTrack: () => void
  /** The song ran out. Moves on, or stops at the end of a list that does not repeat. */
  finishTrack: () => void
  addTrackFromUrl: (link: string) => Promise<Track>
  removeTrack: (id: string) => void
  playTrack: (id: string) => void
  createPlaylist: (name: string, trackId: string) => void
  deletePlaylist: (id: string) => void
  selectPlaylist: (id: string | null) => void
  togglePlaylistTrack: (trackId: string, playlistId: string) => void
}

const VIDEO = /^[\w-]{11}$/

/** The video in a YouTube link, or the id itself. */
export function videoId(input: string): string | null {
  const text = input.trim()
  if (VIDEO.test(text)) return text
  try {
    const url = new URL(text.includes('://') ? text : 'https://' + text)
    const host = url.hostname.replace(/^(www|m|music)\./, '')
    if (host !== 'youtube.com' && host !== 'youtu.be') return null
    const parts = url.pathname.split('/')
    const id = url.searchParams.get('v') ?? (host === 'youtu.be' ? parts[1] : parts[2])
    return id && VIDEO.test(id) ? id : null
  } catch {
    return null
  }
}

const watch = (id: string) => 'https://www.youtube.com/watch?v=' + id

export function toSong({ id, url, title, artist }: Track): Song | null {
  const video = videoId(url) ?? videoId(id)
  return video ? { id: video, title, artist } : null
}

/** The name and channel of a video. Throws when the video cannot be played here. */
export async function findSong(link: string): Promise<Song> {
  const id = videoId(link)
  if (!id) throw new Error('that is not a youtube link')
  const response = await fetch(
    `https://www.youtube.com/oembed?url=${encodeURIComponent(watch(id))}&format=json`
  ).catch(() => null)
  if (!response?.ok) throw new Error('youtube won’t share that video')
  const { title, author_name: artist } = z
    .object({ title: z.string().min(1), author_name: z.string().optional() })
    .parse(await response.json())
  return { id, title, artist }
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

const goTo = (state: MiniPlayerState, id: string): Partial<MiniPlayerState> => ({
  currentId: id,
  isPlaying: true,
  active: true,
  played: state.currentId ? [...state.played, state.currentId].slice(-50) : state.played,
})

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
      loop: 'all',
      isShuffled: true,
      played: [],
      setEnabled: enabled =>
        set(enabled ? { enabled } : { enabled, isPlaying: false, active: false, open: false }),
      setOpen: open => set(state => ({ open, active: state.active || open })),
      setIsPlaying: isPlaying => set(state => ({ isPlaying, active: state.active || isPlaying })),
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
          const next = step(state, 1)
          return next ? goTo(state, next.id) : state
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
        if (state.loop === 'none' && !state.isShuffled && last) set({ isPlaying: false })
        else state.nextTrack()
      },
      addTrackFromUrl: async link => {
        const song = await findSong(link)
        const track = { ...song, url: watch(song.id) }
        set(state => {
          const known = state.tracks.find(item => toSong(item)?.id === song.id)
          return {
            ...goTo(state, known?.id ?? track.id),
            tracks: known ? state.tracks : [track, ...state.tracks],
            activePlaylistId: null,
          }
        })
        return track
      },
      removeTrack: id =>
        set(state => {
          const next = state.currentId === id ? step(state, 1) : undefined
          return {
            tracks: state.tracks.filter(track => track.id !== id),
            playlists: state.playlists.map(list => ({
              ...list,
              trackIds: list.trackIds.filter(item => item !== id),
            })),
            ...(state.currentId === id && { currentId: next?.id === id ? null : next?.id }),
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
      partialize: state => savedSchema.parse(state),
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
