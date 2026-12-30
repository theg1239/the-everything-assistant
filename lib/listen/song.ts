import * as z from 'zod'
import type { Song } from './room'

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

export const watch = (id: string) => 'https://www.youtube.com/watch?v=' + id

/** The name and channel of a video. Throws when the video cannot be played here. */
export async function findSong(link: string, signal?: AbortSignal): Promise<Song> {
  const id = videoId(link)
  if (!id) throw new Error('that is not a youtube link')
  const response = await fetch(
    `https://www.youtube.com/oembed?url=${encodeURIComponent(watch(id))}&format=json`,
    { signal }
  ).catch(() => null)
  if (!response?.ok) throw new Error('youtube won’t share that video', { cause: response?.status })
  const { title, author_name: artist } = z
    .object({ title: z.string().min(1), author_name: z.string().optional() })
    .parse(await response.json())
  return { id, title, artist }
}
