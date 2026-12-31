import { generateText } from 'ai'
import { languageModel, providerOptions } from '@/lib/ai'
import { saveTokenUsage } from '@/lib/db'
import { fetchDirect } from '@/lib/fetch-direct'
import { modelRegistry } from '@/lib/model-registry'
import { papersPath } from '@/lib/output-url'
import { transcribePaper } from '@/lib/prompts'
import { normalizeTokenUsage } from '@/lib/token-usage'
import { openPaper } from './files'

const MAX_BYTES = 12 * 1024 * 1024
const paperHosts = [
  'https://res.cloudinary.com/dlgokzeg9/raw/upload/',
  'https://storage.googleapis.com/examcooker/',
  'https://examcookerprodsi.blob.core.windows.net/exam-assets/',
]

async function openAny(url: string, signal: AbortSignal) {
  const ours = process.env.NEXT_PUBLIC_BASE_URL + papersPath
  if (url.startsWith(ours)) return openPaper(url.slice(ours.length), signal)
  const { href } = new URL(url)
  if (!paperHosts.some(host => href.startsWith(host))) return null
  const response = await fetchDirect(href, { signal })
  if (response.ok) return response.body
  void response.body?.cancel()
  return null
}

async function bytesOf(body: ReadableStream<Uint8Array>) {
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of body) {
    size += chunk.byteLength
    if (size > MAX_BYTES) return null
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

export async function readPaper(url: string, userId: string, signal: AbortSignal) {
  const body = await openAny(url, signal)
  const data = body && (await bytesOf(body))
  if (!data?.subarray(0, 1024).includes('%PDF-')) return null
  const { text, usage } = await generateText({
    model: await languageModel('chat'),
    providerOptions: await providerOptions('chat'),
    instructions: transcribePaper,
    messages: [{ role: 'user', content: [{ type: 'file', data, mediaType: 'application/pdf' }] }],
    maxOutputTokens: 4000,
    abortSignal: signal,
  })
  await saveTokenUsage({
    userId,
    model: modelRegistry.chat.modelId,
    ...normalizeTokenUsage(usage),
    meta: { type: 'paper' },
  })
  return text.trim() || null
}
