'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { mapWithConcurrency } from '@/lib/concurrency'
import { readString } from '@/components/narrow'
import { isRecord } from '@/lib/json'
import { generateUUID } from '@/lib/utils'

export interface DraftFile {
  id: string
  name: string
  contentType: string
  size: number
  progress: number
  preview?: string
  url?: string
}

const MAX_BYTES = 25 * 1024 * 1024
const AT_ONCE = 3
const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf']

class UploadError extends Error {}

function send(file: File, signal: AbortSignal, onProgress: (part: number) => void) {
  return new Promise<{ url: string; name: string; contentType: string }>((resolve, reject) => {
    const request = new XMLHttpRequest()
    const body = new FormData()
    body.append('file', file)
    request.open('POST', '/api/files/upload')
    request.responseType = 'json'
    request.upload.onprogress = event =>
      event.lengthComputable && onProgress((event.loaded / event.total) * 0.92)
    request.onerror = () => reject(new UploadError('couldn’t upload. check your connection'))
    request.onabort = () => reject(signal.reason)
    request.onload = () => {
      const data: unknown = request.response
      const url = isRecord(data) ? readString(data.url) : undefined
      if (request.status < 300 && url && isRecord(data))
        return resolve({
          url,
          name: readString(data.name) || file.name,
          contentType: readString(data.contentType) || file.type,
        })
      reject(
        new UploadError(
          request.status === 415
            ? 'photos and PDFs only'
            : request.status === 413
              ? 'files can be 25 MB at most'
              : request.status === 429
                ? 'too many uploads. try again later'
                : request.status === 401
                  ? 'sign in again to upload'
                  : 'couldn’t upload. try again'
        )
      )
    }
    signal.addEventListener('abort', () => request.abort(), { once: true })
    request.send(body)
  })
}

async function readable(file: File) {
  const { convertDocLikeToPdf, isDocLikeFile } = await import('@/lib/doc-to-pdf')
  if (!isDocLikeFile(file)) return file
  const pdf = await convertDocLikeToPdf(file)
  if (!pdf) throw new UploadError('couldn’t read that document')
  return pdf
}

export function useUploads() {
  const [files, setFiles] = useState<DraftFile[]>([])
  const running = useRef(new Map<string, AbortController>())
  const latest = useRef(files)
  useEffect(() => {
    latest.current = files
  }, [files])

  const change = useCallback(
    (id: string, part: Partial<DraftFile>) =>
      setFiles(current => current.map(file => (file.id === id ? { ...file, ...part } : file))),
    []
  )
  const drop = useCallback((gone: DraftFile[]) => {
    const ids = new Set(gone.map(file => file.id))
    for (const { id, preview } of gone) {
      running.current.get(id)?.abort()
      running.current.delete(id)
      if (preview) URL.revokeObjectURL(preview)
    }
    setFiles(current => current.filter(file => !ids.has(file.id)))
  }, [])

  const add = useCallback(
    (picked: File[]) => {
      const small = picked.filter(file => file.size <= MAX_BYTES)
      if (small.length < picked.length) toast.error('files can be 25 MB at most')
      const known = small.filter(
        file => !file.type.startsWith('image/') || TYPES.includes(file.type)
      )
      if (known.length < small.length) toast.error('that photo type isn’t supported. try a JPEG')
      const drafts = known.map(file => ({
        file,
        draft: {
          id: generateUUID(),
          name: file.name,
          contentType: file.type,
          size: file.size,
          progress: 0,
          preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
        } satisfies DraftFile,
      }))
      for (const { draft } of drafts) running.current.set(draft.id, new AbortController())
      setFiles(current => [...current, ...drafts.map(({ draft }) => draft)])
      void mapWithConcurrency(drafts, AT_ONCE, async ({ file, draft }) => {
        const controller = running.current.get(draft.id)
        if (!controller) return
        try {
          const ready = await readable(file)
          controller.signal.throwIfAborted()
          const saved = await send(ready, controller.signal, progress =>
            change(draft.id, { progress })
          )
          change(draft.id, { ...saved, size: ready.size, progress: 1 })
        } catch (error) {
          if (controller.signal.aborted) return
          toast.error(error instanceof UploadError ? error.message : 'couldn’t upload. try again', {
            id: 'upload-failed',
          })
          drop([draft])
        } finally {
          running.current.delete(draft.id)
        }
      })
    },
    [change, drop]
  )

  const remove = useCallback(
    (id: string) => {
      const file = latest.current.find(item => item.id === id)
      if (!file) return
      drop([file])
      if (file.url) void fetch(file.url, { method: 'DELETE' }).catch(() => {})
    },
    [drop]
  )
  const clear = useCallback(() => drop(latest.current), [drop])

  useEffect(() => {
    const controllers = running.current
    return () => {
      for (const controller of controllers.values()) controller.abort()
    }
  }, [])
  return { files, add, remove, clear }
}
