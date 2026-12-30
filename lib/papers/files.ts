import { isRecord } from '../json'
import { papersPath } from '../output-url'

const PAPER = /^[\w-]+(?:\/[\w-]+)*\.pdf$/i

export function ownPaperLinks<T>(value: T): T {
  const files = process.env.SHARED_PAPERS_FILES
  const text = files && JSON.stringify(value)
  if (!files || !text?.includes(files)) return value
  const ours = process.env.NEXT_PUBLIC_BASE_URL + papersPath
  return JSON.parse(text.replaceAll(files, ours), (_, item) =>
    isRecord(item) && item.source && typeof item.url === 'string' && item.url.startsWith(ours)
      ? { ...item, source: '' }
      : item
  )
}

export async function openPaper(path: string, signal: AbortSignal) {
  const files = process.env.SHARED_PAPERS_FILES
  if (!files || !PAPER.test(path)) return null
  const response = await fetch(files + path, { signal, redirect: 'manual' })
  if (response.ok) return response.body
  void response.body?.cancel()
  if (response.status === 404 || response.status === 403) return null
  throw new Error(`Paper storage responded with ${response.status}`)
}
