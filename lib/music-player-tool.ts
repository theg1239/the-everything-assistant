import { descriptions } from './tool-descriptions'
import { tool } from 'ai'
import * as z from 'zod'

export type MusicPlayerToolState = {
  isPlaying: boolean
  currentTrack: { id: string; title: string; artist: string } | null
  progress: string
  duration: string
  progressPercent: number
  trackPosition: string | null
  loopMode: 'none' | 'all' | 'current'
  shuffle: boolean
  trackCount: number
  tracks: Array<{ id: string; title: string; artist: string }>
}

type PlayerTrack = MusicPlayerToolState['tracks'][number]

const MAX_SEARCH_RESULTS = 10

/**
 * Case-insensitive substring search over the loaded tracks' title and artist. Returns every
 * candidate in queue order; the model picks one by id (nothing is chosen here).
 */
function searchTracks(tracks: readonly PlayerTrack[], query: string): PlayerTrack[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return []
  return tracks.filter(
    track =>
      track.title.toLowerCase().includes(needle) || track.artist.toLowerCase().includes(needle)
  )
}

export function createMusicPlayerTool(playerState?: MusicPlayerToolState | null) {
  return {
    musicPlayer: tool({
      description: descriptions.musicPlayer.description,
      inputSchema: z.object({
        action: z
          .enum([
            'getStatus',
            'search',
            'play',
            'pause',
            'togglePlay',
            'next',
            'previous',
            'playTrack',
            'toggleShuffle',
            'toggleLoop',
            'setLoopMode',
          ])
          .describe(descriptions.musicPlayer.action),
        query: z.string().optional().describe(descriptions.musicPlayer.query),
        trackId: z.string().optional().describe(descriptions.musicPlayer.trackId),
        loopMode: z
          .enum(['none', 'all', 'current'])
          .optional()
          .describe(descriptions.musicPlayer.loopMode),
      }),
      execute: async ({ action, query, trackId, loopMode }) => {
        switch (action) {
          case 'getStatus': {
            if (!playerState) {
              return {
                success: true,
                action: 'getStatus',
                clientAction: 'GET_STATUS',
                status: 'unknown',
                message:
                  'Music player state is not available. Open the music player to load tracks.',
              }
            }

            if (!playerState.currentTrack) {
              return {
                success: true,
                action: 'getStatus',
                clientAction: 'GET_STATUS',
                status: 'idle',
                isPlaying: false,
                currentTrack: null,
                trackCount: playerState.trackCount,
                message: 'No track is currently loaded in the music player.',
              }
            }

            return {
              success: true,
              action: 'getStatus',
              clientAction: 'GET_STATUS',
              status: playerState.isPlaying ? 'playing' : 'paused',
              isPlaying: playerState.isPlaying,
              currentTrack: playerState.currentTrack,
              progress: playerState.progress,
              duration: playerState.duration,
              progressPercent: playerState.progressPercent,
              trackPosition: playerState.trackPosition,
              loopMode: playerState.loopMode,
              shuffle: playerState.shuffle,
              trackCount: playerState.trackCount,
              message: playerState.isPlaying
                ? `Now playing: "${playerState.currentTrack.title}" by ${playerState.currentTrack.artist} (${playerState.progress} / ${playerState.duration})`
                : `Paused: "${playerState.currentTrack.title}" by ${playerState.currentTrack.artist}`,
            }
          }

          case 'search': {
            if (!query) {
              return {
                success: false,
                action: 'search',
                error: 'Search query required',
                message: 'Please provide a search term to find songs.',
              }
            }

            if (!playerState?.tracks?.length) {
              return {
                success: true,
                action: 'search',
                query,
                searchResults: [],
                totalResults: 0,
                message: 'No tracks loaded in the music player to search.',
              }
            }

            const results = searchTracks(playerState.tracks, query)

            return {
              success: true,
              action: 'search',
              query,
              clientAction: 'SEARCH',
              searchResults: results.slice(0, MAX_SEARCH_RESULTS),
              totalResults: results.length,
              message:
                results.length > 0
                  ? `Found ${results.length} track${results.length > 1 ? 's' : ''} matching "${query}"`
                  : `No tracks found matching "${query}"`,
            }
          }

          case 'play': {
            return {
              success: true,
              action: 'play',
              clientAction: 'PLAY',
              message: 'Resuming playback.',
            }
          }

          case 'pause': {
            return {
              success: true,
              action: 'pause',
              clientAction: 'PAUSE',
              message: 'Pausing playback.',
            }
          }

          case 'togglePlay': {
            return {
              success: true,
              action: 'togglePlay',
              clientAction: 'TOGGLE_PLAY',
              message: 'Toggling playback.',
            }
          }

          case 'next': {
            return {
              success: true,
              action: 'next',
              clientAction: 'NEXT',
              message: 'Skipping to next track.',
            }
          }

          case 'previous': {
            return {
              success: true,
              action: 'previous',
              clientAction: 'PREVIOUS',
              message: 'Going to previous track.',
            }
          }

          case 'playTrack': {
            if (!trackId) {
              return {
                success: false,
                action: 'playTrack',
                error: 'trackId required',
                message:
                  'playTrack needs an exact trackId. Call action "search" first and pick the id from searchResults.',
              }
            }
            const knownTrack = playerState?.tracks.find(track => track.id === trackId)
            return {
              success: true,
              action: 'playTrack',
              trackId,
              clientAction: 'PLAY_TRACK',
              ...(knownTrack ? { matchedTrack: knownTrack } : {}),
              message: knownTrack
                ? `Playing: "${knownTrack.title}" by ${knownTrack.artist}`
                : `Playing track with ID: ${trackId}`,
            }
          }

          case 'toggleShuffle': {
            return {
              success: true,
              action: 'toggleShuffle',
              clientAction: 'TOGGLE_SHUFFLE',
              message: 'Toggling shuffle mode.',
            }
          }

          case 'toggleLoop': {
            return {
              success: true,
              action: 'toggleLoop',
              clientAction: 'TOGGLE_LOOP',
              message: 'Cycling loop mode.',
            }
          }

          case 'setLoopMode': {
            if (!loopMode) {
              return {
                success: false,
                action: 'setLoopMode',
                error: 'Loop mode required',
                message: 'Please specify loop mode: none, all, or current.',
              }
            }
            return {
              success: true,
              action: 'setLoopMode',
              loopMode,
              clientAction: 'SET_LOOP_MODE',
              message: `Setting loop mode to: ${loopMode === 'none' ? 'off' : loopMode === 'all' ? 'loop all' : 'loop current track'}`,
            }
          }

          default:
            return {
              success: false,
              error: 'Unknown action',
              message: 'Invalid music player action.',
            }
        }
      },
    }),
  }
}
