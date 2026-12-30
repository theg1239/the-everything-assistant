import { createSearchTool } from '@parallel-web/ai-sdk-tools'
import type { Song } from './room'
import { findSong, videoId } from './song'

const youtube = createSearchTool({
  mode: 'turbo',
  max_results: 10,
  source_policy: { include_domains: ['youtube.com'] },
})

/** YouTube's answers for a video that is private, gone or kept off other sites. */
const refused = new Set<unknown>([400, 401, 403, 404])

/** Songs on YouTube, best match first. Videos their owners keep off other sites are left out. */
export async function searchSongs(query: string, signal?: AbortSignal): Promise<Song[]> {
  const found = await youtube.execute!(
    {
      search_queries: [`${query} official audio`.slice(0, 200)],
      objective: `YouTube video pages that play this music: ${query}`,
    },
    { toolCallId: 'songs', messages: [], context: undefined, abortSignal: signal }
  )
  if (!('results' in found)) return []
  const names = new Map<string, string>()
  for (const { url, title } of found.results) {
    const id = videoId(url)
    if (id && title && !names.has(id)) names.set(id, title.replace(/ - YouTube( Music)?$/, ''))
  }
  const songs = await Promise.all(
    [...names].map(([id, title]) =>
      findSong(id, signal).catch((error: Error) =>
        refused.has(error.cause) ? null : { id, title }
      )
    )
  )
  return songs.filter(song => song !== null)
}
