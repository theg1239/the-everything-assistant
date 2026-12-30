import { useQuery } from '@tanstack/react-query'
import * as z from 'zod'
import type { Song } from './room'

/** `at` is missing when the words came without times. */
export type Line = { at?: number; words: string }

export function parseLyrics(text: string): Line[] {
  const lines = text.split('\n')
  const timed = lines.flatMap(line => {
    const match = line.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/)
    const words = match?.[3]?.trim()
    return match && words ? [{ at: Number(match[1]) * 60 + Number(match[2]), words }] : []
  })
  return timed.length ? timed : lines.flatMap(line => (line.trim() ? [{ words: line.trim() }] : []))
}

/** Video titles carry more than the song's name, which finds no lyrics. */
export function searchTerms({ title, artist = '' }: Song) {
  const clean = title.replace(/\s*[([][^)\]]*[)\]]/g, '').trim() || title
  const [singer, name] = clean.split(/\s+[-–]\s+/, 2)
  return singer && name
    ? { title: name, artist: singer }
    : {
        title: clean,
        artist: artist
          .replace(/\s*(- topic|vevo|official)$/i, '')
          .replace(/\s+(ft|feat)\..*$/i, ''),
      }
}

export const useLyrics = (song: Song | undefined) =>
  useQuery({
    queryKey: ['lyrics', song?.id],
    enabled: !!song,
    staleTime: Infinity,
    retry: 1,
    queryFn: async () => {
      const response = await fetch('/api/lyrics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(searchTerms(song!)),
      })
      if (response.status === 404) return []
      if (!response.ok) throw new Error('lyrics')
      return parseLyrics(z.object({ lyrics: z.string() }).parse(await response.json()).lyrics)
    },
  })
