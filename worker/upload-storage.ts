import { env } from 'cloudflare:workers'
import type { ChatUpload } from '../lib/upload-storage'

export async function storeUpload(upload: ChatUpload) {
  const { key, body, httpMetadata, customMetadata } = upload
  await env.UPLOADS.put(key, body, { httpMetadata, customMetadata })
}

export const readUpload = (key: string) => env.UPLOADS.get(key)
export const deleteUpload = (key: string) => env.UPLOADS.delete(key)

export async function deleteUploads(prefix: string) {
  for (;;) {
    const { objects, truncated } = await env.UPLOADS.list({ prefix })
    if (objects.length) await env.UPLOADS.delete(objects.map(object => object.key))
    if (!truncated) return
  }
}
