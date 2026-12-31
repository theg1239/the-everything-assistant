import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createOpenAI } from '@ai-sdk/openai'
import { embedMany } from 'ai'
import pg from 'pg'
import { extractText, getDocumentProxy } from 'unpdf'
import { ragEmbeddingDim, ragEmbeddingModelId } from '../lib/rag-config'
import { syncGeneratedCorpus } from './rag-sync-transaction'
import { regulationChunks } from './regulation-chunks'

async function main() {
  const [file, version, confirm] = process.argv.slice(2)
  if (!file || !version)
    throw new Error('Usage: sync-regulations.ts <file.pdf> <version> [--confirm-sync]')
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(file)))
  const { text } = await extractText(pdf, { mergePages: false })
  if (!text.join(' ').includes(`Version ${version}`)) throw new Error('The file is another version')
  const { chunks, sections } = await regulationChunks(text, `FFCS academic regulations ${version}`)
  console.log(`${chunks.length} chunks from ${sections.length} sections`)
  if (confirm !== '--confirm-sync') return
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL2, max: 1 })
  const client = await pool.connect()
  try {
    const result = await syncGeneratedCorpus({
      client,
      source: 'academic-regulations',
      replaces: ['pdf'],
      hash: createHash('sha256')
        .update(JSON.stringify([ragEmbeddingModelId, ragEmbeddingDim, chunks]))
        .digest('hex'),
      count: chunks.length,
      commit: version,
      model: ragEmbeddingModelId,
      assertCurrentHead: async () => {},
      prepareRows: async () => {
        const model = createOpenAI({ apiKey: process.env.OPENAI_API_KEY }).embedding(
          ragEmbeddingModelId
        )
        const { embeddings } = await embedMany({ model, values: chunks })
        if (embeddings.some(vector => vector.length !== ragEmbeddingDim))
          throw new Error('Unexpected embedding dimension')
        return chunks.map((text, i) => ({ text, vector: embeddings[i]! }))
      },
    })
    console.log(`regulations ${result}`)
  } finally {
    client.release()
    await pool.end()
  }
}

main().catch(error => {
  console.error(
    'Regulations sync failed:',
    error instanceof Error ? error.message : 'unknown error'
  )
  process.exitCode = 1
})
