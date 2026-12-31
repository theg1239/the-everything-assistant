import { tool } from 'ai'
import * as z from 'zod'
import { descriptions } from '@/lib/tool-descriptions'
import { openFile, Unreadable, type FilePart } from './read'

type Opened = { success: boolean; files: string[]; missed?: Missed[]; closed?: boolean }
type Missed = { url: string; reason: string }

const text = (value: unknown): FilePart => ({
  type: 'text',
  text: typeof value === 'string' ? value : JSON.stringify(value),
})

export function documentsTool(userId: string, open: typeof openFile = openFile) {
  const kept = new Map<string, FilePart[]>()

  async function read(url: string, signal: AbortSignal): Promise<{ parts: FilePart[] } | Missed> {
    const known = kept.get(url)
    if (known) return { parts: known }
    try {
      const parts = await open(url, userId, signal)
      kept.set(url, parts)
      return { parts }
    } catch (error) {
      if (error instanceof Unreadable) return { url, reason: error.message }
      console.error('[readDocuments] failed', error)
      return {
        url,
        reason: signal.aborted
          ? 'it did not open in time'
          : 'it could not be read. the file may be damaged, empty or locked',
      }
    }
  }

  return tool({
    description: descriptions.readDocuments.description,
    inputSchema: z.object({
      urls: z.array(z.string().max(500)).min(1).max(4).describe(descriptions.readDocuments.urls),
    }),
    execute: async ({ urls }, { abortSignal }): Promise<Opened> => {
      const signal = AbortSignal.any([
        AbortSignal.timeout(20_000),
        ...(abortSignal ? [abortSignal] : []),
      ])
      const all = [...new Set(urls)]
      const results = await Promise.all(all.map(url => read(url, signal)))
      abortSignal?.throwIfAborted()
      const files = all.filter((_, i) => 'parts' in results[i]!)
      const missed = results.filter(result => 'reason' in result)
      return { success: files.length > 0, files, ...(missed.length && { missed }) }
    },
    toModelOutput: async ({ output }) => {
      if (!output.files?.length) return { type: 'text', value: JSON.stringify(output) }
      if (output.closed) {
        const { files } = output
        return { type: 'text', value: JSON.stringify({ openedEarlierAndClosedSince: files }) }
      }
      const signal = AbortSignal.timeout(8000)
      const parts = await Promise.all(
        output.files.map(async url => {
          const result = await read(url, signal)
          return 'parts' in result ? [text(`file ${url}`), ...result.parts] : [text(result)]
        })
      )
      const missed = output.missed ? [text({ missed: output.missed })] : []
      return { type: 'content', value: [...parts.flat(), ...missed] }
    },
  })
}
