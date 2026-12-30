import { env } from 'cloudflare:workers'
import type { ChatUpload } from '../lib/upload-storage'

export async function storeUpload(upload: ChatUpload): Promise<string> {
  const { key, body, httpMetadata, customMetadata } = upload
  await env.UPLOADS.put(key, body, { httpMetadata, customMetadata })
  const base = process.env.R2_PUBLIC_BASE_URL || 'https://cdn.everything-assistant.com'
  return `${base.replace(/\/$/, '')}/${encodeURIComponent(key)}`
}
