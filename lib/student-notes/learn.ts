import { createHash } from 'node:crypto'
import type { OpenAIProvider } from '@ai-sdk/openai'
import { embedMany } from 'ai'
import type { Pool } from 'pg'
import { modelRegistry } from '../model-registry'
import { ragEmbeddingDim, ragEmbeddingModelId } from '../rag-config'
import { readThreads, type StudentNote } from './read'
import { noteText, saveThread } from './store'
import type { Thread } from './thread'

const reader = modelRegistry.matching.modelId
export const noteModels = `${reader} ${ragEmbeddingModelId} ${ragEmbeddingDim}`

export async function learnThreads(
  openai: OpenAIProvider,
  pool: Pick<Pool, 'connect'>,
  threads: Thread[],
  abortSignal: AbortSignal
): Promise<StudentNote[]> {
  const notes = await readThreads(openai(reader), threads, abortSignal)
  const all = [...notes.values()].flat()
  const { embeddings } = await embedMany({
    model: openai.embedding(ragEmbeddingModelId),
    values: all.map(noteText),
    abortSignal,
  })
  const vectors = new Map(all.map((note, i) => [note, embeddings[i]]))
  for (const thread of threads) {
    const found = notes.get(thread.id)!.map(note => ({ ...note, vector: vectors.get(note)! }))
    const client = await pool.connect()
    await saveThread(client, thread, found, noteModels).finally(() => client.release())
  }
  return all
}

export type Tip = { id: string; claim: string; correction: string | null; createdAt: Date }

export const tipThread = ({ id, claim, correction, createdAt }: Tip): Thread => ({
  id: `tip_${createHash('sha256').update(id).digest('hex').slice(0, 24)}`,
  forum: 'Vit Vellore, answered inside the campus assistant',
  postedAt: createdAt,
  title: `Is this still true? ${claim}`,
  body: '',
  imageText: '',
  comments: [{ depth: 0, score: 1, body: correction ?? 'Yes, this is still true.' }],
})
