import { NextRequest, NextResponse } from 'next/server'
import * as z from 'zod'
import { publicLookup, tooManyLookups } from '@/lib/public-lookup'

const field = z.string().max(200).trim().default('')
const trackSchema = z.strictObject({ title: field, artist: field, album: field })
const lrclibResponseSchema = z.array(
  z.object({
    trackName: z.string().nullish(),
    artistName: z.string().nullish(),
    albumName: z.string().nullish(),
    syncedLyrics: z.string().nullish(),
    plainLyrics: z.string().nullish(),
  })
)

async function readTrack(req: Request) {
  const reader = req.body?.getReader()
  if (!reader) return
  const decoder = new TextDecoder()
  let body = ''
  let bytes = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    bytes += value.byteLength
    if (bytes > 4096) {
      await reader.cancel()
      return
    }
    body += decoder.decode(value, { stream: true })
  }
  return trackSchema.parse(JSON.parse(body + decoder.decode()))
}

export async function POST(req: NextRequest) {
  const track = await readTrack(req).catch(() => undefined)
  if (!track || (!track.title && !track.artist)) {
    return NextResponse.json({ error: 'Invalid title, artist or album' }, { status: 400 })
  }

  const { title, artist, album } = track
  try {
    const result = await publicLookup(req, 'lyrics', [title, artist, album], async () => {
      const url = new URL('https://lrclib.net/api/search')
      if (title) url.searchParams.set('track_name', title)
      if (artist) url.searchParams.set('artist_name', artist)
      if (album) url.searchParams.set('album_name', album)
      url.searchParams.set('limit', '1')
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) })
      if (!res.ok) throw new Error('Lyrics upstream failed')
      const [first] = lrclibResponseSchema.parse(await res.json())
      const lyrics = first?.syncedLyrics || first?.plainLyrics
      if (!lyrics) return { data: { error: 'Lyrics not found' }, ttl: 300 }
      return {
        data: {
          lyrics,
          title: first?.trackName ?? title,
          artist: first?.artistName ?? artist,
          album: first?.albumName ?? album,
        },
        ttl: 3 * 3600,
      }
    })
    if (!result) return tooManyLookups()
    return NextResponse.json(result, { status: 'error' in result ? 404 : 200 })
  } catch {
    return NextResponse.json({ error: 'Lyrics service unavailable' }, { status: 503 })
  }
}
