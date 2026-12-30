import { tool } from 'ai'
import * as z from 'zod'
import type { Song } from './listen/room'
import { searchSongs } from './listen/search-songs'
import { findSong, videoId } from './listen/song'
import { descriptions } from './tool-descriptions'

type NamedSong = Required<Song>

export type MusicPlayerToolState = {
  /** In a listening room, where the queue belongs to everyone. */
  together: boolean
  isPlaying: boolean
  currentTrack: NamedSong | null
  progress: string
  duration: string
  progressPercent: number
  trackPosition: string | null
  loopMode: 'none' | 'all' | 'current'
  shuffle: boolean
  trackCount: number
  tracks: NamedSong[]
  upNext?: NamedSong[]
}

const copy = descriptions.musicPlayer
const inputSchema = z.object({
  action: z
    .enum([
      'search',
      'playSong',
      'queueSong',
      'getStatus',
      'play',
      'pause',
      'next',
      'previous',
      'toggleShuffle',
      'setLoopMode',
    ])
    .describe(copy.action),
  query: z.string().trim().min(1).max(150).optional().describe(copy.query),
  songId: z.string().optional().describe(copy.songId),
  loopMode: z.enum(['none', 'all', 'current']).optional().describe(copy.loopMode),
})

const failed = (message: string) => ({ success: false as const, message })

export function createMusicPlayerTool(player?: MusicPlayerToolState | null) {
  const found = new Map<string, Song>()

  /** The songs whose title or artist holds every word asked for. */
  function owned(query: string) {
    const words = query.toLowerCase().split(/\s+/)
    return (player?.tracks ?? []).filter(({ title, artist }) => {
      const name = `${title} ${artist}`.toLowerCase()
      return words.every(word => name.includes(word))
    })
  }

  async function songFor(id: string, signal?: AbortSignal): Promise<Song> {
    const video = videoId(id) ?? ''
    const known =
      (player?.currentTrack?.id === video ? player.currentTrack : undefined) ??
      player?.tracks.find(track => track.id === video) ??
      player?.upNext?.find(track => track.id === video) ??
      found.get(video)
    return known ?? (await findSong(id, signal))
  }

  return {
    musicPlayer: tool({
      description: copy.description,
      inputSchema,
      execute: async ({ action, query, songId, loopMode }, { abortSignal }) => {
        switch (action) {
          case 'search': {
            if (!query) return failed('Search needs a query.')
            const mine = owned(query).slice(0, 5)
            const songs = await searchSongs(query, abortSignal).catch((error: unknown) => {
              console.error('Song search failed', error)
              return null
            })
            if (!songs && !mine.length) return failed('Song search is not working right now.')
            for (const song of songs ?? []) found.set(song.id, song)
            const more = (songs ?? []).filter(song => !mine.some(({ id }) => id === song.id))
            return { success: true, inTheirList: mine, onYouTube: more }
          }
          case 'playSong':
          case 'queueSong': {
            if (!songId) return failed('Search first, then pass the id of a result.')
            const song = await songFor(songId, abortSignal).catch(() => null)
            if (!song) return failed('That video cannot be played here. Pick another result.')
            const waits =
              action === 'queueSong' ||
              (player?.together &&
                player.currentTrack?.id !== song.id &&
                !player.tracks.some(({ id }) => id === song.id))
            return {
              success: true,
              action,
              song,
              message: !waits
                ? 'Playing now.'
                : player?.together
                  ? 'Added to the queue of the listening room they are in.'
                  : 'Up next, or playing now if there was no music on.',
            }
          }
          case 'getStatus': {
            if (!player) return failed('The player has not said what is on.')
            const { tracks, loopMode, shuffle, upNext, ...status } = player
            const queued = upNext ?? (player.together ? tracks : [])
            return player.together
              ? { success: true, ...status, upNext: queued }
              : { success: true, ...status, loopMode, shuffle, upNext: queued }
          }
          case 'previous':
            if (player?.together)
              return failed('Previous song is not supported in a listening room.')
            return { success: true, action }
          case 'toggleShuffle':
            if (player?.together) return failed('Shuffle is not supported in a listening room.')
            return { success: true, action }
          case 'setLoopMode':
            if (player?.together) return failed('Repeat is not supported in a listening room.')
            if (!loopMode) return failed('setLoopMode needs a loopMode.')
            return { success: true, action, loopMode }
          default:
            return { success: true, action }
        }
      },
    }),
  }
}
