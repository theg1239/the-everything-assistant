import { type VtopFile } from '@/lib/vtop-schema'
import { fetchDirect } from '@/lib/fetch-direct'
import { vtopProxyBaseUrl } from '@/lib/vtop-proxy'

const maxBytes = 3 * 1024 * 1024
const maxChars = 16_000

async function office(bytes: Uint8Array) {
  const { Unzip, UnzipInflate } = await import('fflate')
  const entries = new Map<number, string>()
  let expanded = 0
  const zip = new Unzip(file => {
    const match = file.name.match(/^(?:word\/document|ppt\/slides\/slide(\d+))\.xml$/)
    if (!match || Number(match[1]) > 24) return
    const decoder = new TextDecoder()
    let xml = ''
    file.ondata = (error, data, done) => {
      if (error) throw error
      expanded += data.length
      if (expanded > maxBytes) throw new Error('document too large')
      xml += decoder.decode(data, { stream: !done })
      if (done)
        entries.set(
          Number(match[1] ?? 0),
          xml
            .replace(/<[^>]*>/g, ' ')
            .replaceAll('&lt;', '<')
            .replaceAll('&gt;', '>')
            .replaceAll('&amp;', '&')
        )
    }
    file.start()
  })
  zip.register(UnzipInflate)
  for (let i = 0; i < bytes.length; i += 4096)
    zip.push(bytes.subarray(i, i + 4096), i + 4096 >= bytes.length)
  return [...entries]
    .sort(([a], [b]) => a - b)
    .map(([, text]) => text)
    .join('\n')
}

export async function documentText(file: VtopFile, signal: AbortSignal) {
  if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > maxBytes) return null
  const base = new URL(vtopProxyBaseUrl())
  const url = new URL(file.url, base)
  if (
    url.origin !== base.origin ||
    !url.pathname.startsWith('/files/' + encodeURIComponent(file.id) + '/')
  )
    return null
  const response = await fetchDirect(url, { signal })
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel()
    return null
  }
  const reader = response.body.getReader()
  const buffer = new Uint8Array(file.size)
  let size = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      if (size + value.length > buffer.length) return null
      buffer.set(value, size)
      size += value.length
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  if (size !== file.size) return null
  let text = ''
  if (/\.pdf$/i.test(file.name)) {
    const { extractText } = await import('unpdf')
    const result = await extractText(buffer, {
      pages: Array.from({ length: 12 }, (_, i) => i + 1),
      mergePages: true,
    })
    text = result.text
  } else if (/\.(docx|pptx)$/i.test(file.name)) text = await office(buffer)
  else if (/\.(txt|md|csv)$/i.test(file.name)) text = new TextDecoder().decode(buffer)
  return text.replace(/\s+/g, ' ').trim().slice(0, maxChars) || null
}
