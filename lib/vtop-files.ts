import { temporaryId, uploadKey, uploadPath } from './upload-access'
import { storeUpload } from '@/lib/upload-storage'
import { fetchDirect } from './fetch-direct'
import { type VtopFile } from './vtop-schema'
import { vtopProxyBaseUrl } from './vtop-proxy'

export async function keepFiles(
  userId: string,
  files: VtopFile[],
  progress: (message: string) => void,
  signal?: AbortSignal,
  put = storeUpload
) {
  const kept: VtopFile[] = []
  let bytes = 0
  for (const file of files) {
    signal?.throwIfAborted()
    progress('downloading ' + (kept.length + 1) + ' of ' + files.length)
    const url = new URL(file.url)
    if (
      url.origin !== new URL(vtopProxyBaseUrl()).origin ||
      !url.pathname.startsWith('/files/' + file.id + '/') ||
      url.username ||
      url.password
    )
      throw Error('unexpected download')
    bytes += file.size
    if (file.size <= 0 || file.size > 25 * 1024 * 1024 || bytes > 100 * 1024 * 1024)
      throw Error('download too large')
    const response = await fetchDirect(url, { signal })
    if (!response.ok || Number(response.headers.get('content-length')) !== file.size)
      throw Error('download unavailable')
    const data = await response.arrayBuffer()
    const pdf = new TextDecoder().decode(data.slice(0, 5)) === '%PDF-'
    const id = temporaryId()
    const name = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-120) || 'document'
    const expires = Date.now() + 30 * 86400000
    const contentType = pdf ? 'application/pdf' : 'application/octet-stream'
    await put({
      key: uploadKey(userId, id),
      body: new File([data], name, { type: contentType }),
      httpMetadata: {
        contentType,
        contentDisposition: (pdf ? 'inline' : 'attachment') + '; filename="' + name + '"',
      },
      customMetadata: { uploader: userId, originalName: name, expires: String(expires) },
    })
    kept.push({
      id,
      name,
      size: file.size,
      contentType,
      expiresAt: new Date(expires).toISOString(),
      url: new URL(uploadPath + '?id=' + id, process.env.NEXTAUTH_URL).href,
    })
  }
  return kept
}
