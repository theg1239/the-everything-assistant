import { generateText } from 'ai'
import { languageModel, providerOptions } from '@/lib/ai'
import { saveTokenUsage } from '@/lib/db'
import { fetchDirect } from '@/lib/fetch-direct'
import { modelRegistry } from '@/lib/model-registry'
import { papersPath } from '@/lib/output-url'
import { transcribePaper } from '@/lib/prompts'
import { normalizeTokenUsage } from '@/lib/token-usage'
import { uploadKey, uploadPath } from '@/lib/upload-access'
import { readUpload } from '@/lib/upload-storage'
import { openPaper } from './files'

const MAX_BYTES = 12 * 1024 * 1024
const paperHosts = [
  'https://res.cloudinary.com/dlgokzeg9/raw/upload/',
  'https://storage.googleapis.com/examcooker/',
  'https://examcookerprodsi.blob.core.windows.net/exam-assets/',
]

export class Unreadable extends Error {}

async function openAny(url: string, userId: string, signal: AbortSignal) {
  const ours = process.env.NEXT_PUBLIC_BASE_URL + papersPath
  if (url.startsWith(ours)) {
    const body = await openPaper(url.slice(ours.length), signal)
    if (!body) throw new Unreadable('the file is missing')
    return body
  }
  const { href, origin, pathname, searchParams } = new URL(url)
  if (origin === new URL(process.env.NEXTAUTH_URL!).origin && pathname === uploadPath) {
    const file = await readUpload(uploadKey(userId, searchParams.get('id') ?? ''))
    if (!file) throw new Unreadable('the file has expired')
    return file.body
  }
  if (!paperHosts.some(host => href.startsWith(host)))
    throw new Unreadable('this link is a web page, not a file that can be read here')
  const response = await fetchDirect(href, { signal })
  if (response.ok && response.body) return response.body
  void response.body?.cancel()
  throw new Unreadable(`the site holding it answered ${response.status}`)
}

async function bytesOf(body: ReadableStream<Uint8Array>) {
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of body) {
    size += chunk.byteLength
    if (size > MAX_BYTES) throw new Unreadable('the file is too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

export async function readPaper(url: string, userId: string, signal: AbortSignal) {
  const data = await bytesOf(await openAny(url, userId, signal))
  if (!data.subarray(0, 1024).includes('%PDF-')) throw new Unreadable('the file is not a PDF')
  const { text, usage } = await generateText({
    model: await languageModel('chat'),
    providerOptions: await providerOptions('chat'),
    instructions: transcribePaper,
    messages: [{ role: 'user', content: [{ type: 'file', data, mediaType: 'application/pdf' }] }],
    maxOutputTokens: 5000,
    abortSignal: signal,
  })
  await saveTokenUsage({
    userId,
    model: modelRegistry.chat.modelId,
    ...normalizeTokenUsage(usage),
    meta: { type: 'paper' },
  })
  if (!text.trim()) throw new Unreadable('nothing in it could be read')
  return text.trim()
}
