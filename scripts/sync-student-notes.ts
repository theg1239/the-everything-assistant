import { createOpenAI } from '@ai-sdk/openai'
import { embedMany } from 'ai'
import pg from 'pg'
import { modelRegistry } from '../lib/model-registry'
import { ragEmbeddingDim, ragEmbeddingModelId } from '../lib/rag-config'
import { inBatches, readThreads } from '../lib/student-notes/read'
import {
  createNoteTables,
  noteText,
  savedThreads,
  saveThread,
  unreadThreads,
} from '../lib/student-notes/store'

const readers = 12
const reader = modelRegistry.matching.modelId
const models = `${reader} ${ragEmbeddingModelId} ${ragEmbeddingDim}`

async function main() {
  const { REDDIT_DATABASE, DATABASE_URL2, OPENAI_API_KEY } = process.env
  if (process.argv[2] !== '--confirm-sync' || !REDDIT_DATABASE || !DATABASE_URL2 || !OPENAI_API_KEY)
    throw new Error('Needs --confirm-sync, REDDIT_DATABASE, DATABASE_URL2 and OPENAI_API_KEY')

  const saved = new pg.Client({ connectionString: REDDIT_DATABASE })
  await saved.connect()
  await saved.query('SET default_transaction_read_only = on')
  const threads = await savedThreads(saved).finally(() => saved.end())

  const pool = new pg.Pool({ connectionString: DATABASE_URL2, max: 4 })
  const openai = createOpenAI({ apiKey: OPENAI_API_KEY })
  try {
    await createNoteTables(pool, ragEmbeddingDim)
    const unread = await unreadThreads(pool, threads, models)
    const batches = inBatches(unread)
    console.log(
      `${threads.length} threads saved, ${unread.length} to read in ${batches.length} batches`
    )

    const queue = batches.values()
    let kept = 0
    let failed = 0
    const read = async () => {
      for (const batch of queue)
        try {
          const signal = AbortSignal.timeout(120_000)
          const notes = await readThreads(openai(reader), batch, signal)
          const all = [...notes.values()].flat()
          const { embeddings } = await embedMany({
            model: openai.embedding(ragEmbeddingModelId),
            values: all.map(noteText),
            abortSignal: signal,
          })
          const vectors = new Map(all.map((note, i) => [note, embeddings[i]]))
          for (const thread of batch) {
            const found = notes
              .get(thread.id)!
              .map(note => ({ ...note, vector: vectors.get(note)! }))
            const client = await pool.connect()
            await saveThread(client, thread, found, models).finally(() => client.release())
          }
          kept += all.length
        } catch (error) {
          failed++
          console.error('Batch failed:', error instanceof Error ? error.message : 'unknown error')
        }
    }
    await Promise.all(Array.from({ length: readers }, read))
    console.log(`${kept} notes kept, ${failed} batches failed`)
    if (failed) process.exitCode = 1
  } finally {
    await pool.end()
  }
}

main().catch(error => {
  console.error('Sync failed:', error instanceof Error ? error.message : 'unknown error')
  process.exitCode = 1
})
