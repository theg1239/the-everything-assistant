import type { LegacyAttachment, LegacyMessage } from '@/lib/ai-message-conversion'
import { checkMCPServerUrl } from '@/lib/mcp-url-policy'

const MAX_FILE_BYTES = 50 * 1024 * 1024

const isUpload = (url: string) =>
  url.startsWith(process.env.NEXT_PUBLIC_BASE_URL + '/api/files/upload?')

/** Whether a link opens as the kind of file its ending promises. */
async function opens(file: LegacyAttachment, get: typeof fetch) {
  if (isUpload(file.url)) return true
  if (!checkMCPServerUrl(file.url.replace(/^http:/i, 'https:')).ok) return false
  try {
    const response = await get(file.url, { signal: AbortSignal.timeout(3000) })
    void response.body?.cancel().catch(() => {})
    const type = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? ''
    return (
      response.ok &&
      Number(response.headers.get('content-length')) <= MAX_FILE_BYTES &&
      (/^(application|binary)\/octet-stream$/.test(type) ||
        type.split('/')[0] === file.contentType?.split('/')[0])
    )
  } catch {
    return false
  }
}

/**
 * OpenAI fails the whole reply when it can't fetch one file, and a dead link stays in the
 * chat's history. Links that don't open are left out and named, so the reply can say so.
 */
export async function dropUnreadableFiles(messages: LegacyMessage[], get: typeof fetch = fetch) {
  return Promise.all(
    messages.map(async message => {
      const files = message.attachments
      if (message.role !== 'user' || !files?.length) return message
      const readable = await Promise.all(files.map(file => opens(file, get)))
      if (readable.every(Boolean)) return message
      const missing = files.filter((_, i) => !readable[i]).map(file => file.name || file.url)
      return {
        ...message,
        attachments: files.filter((_, i) => readable[i]),
        content: `${message.content}\n\n[INTERNAL - FILES]: These could not be opened, so their contents are unknown: ${missing.join(', ')}. Tell the user.`,
      }
    })
  )
}
