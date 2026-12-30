import { NextResponse } from 'next/server'
import { getAccessStore } from '@/lib/access-store'
import { fileId, modelReadKey, reserveUpload, uploadKey, uploadPath } from '@/lib/upload-access'
import { storeUpload, readUpload, deleteUpload } from '@/lib/upload-storage'
import { nanoid } from 'nanoid'
import { auth } from '@/lib/auth'
import { readSettings } from '@/lib/settings'

const MAX_FILE_MB = 25

type UploadType = { contentType: string; inline: boolean }

/**
 * Content type from the file's magic bytes; the client-claimed type is not
 * trusted. Only raster images are served inline; PDFs are served as attachments.
 * Everything else (SVG, HTML, ...) is rejected.
 */
function detectUploadType(bytes: Uint8Array): UploadType | null {
  const startsWith = (signature: number[], offset = 0) =>
    signature.every((byte, i) => bytes[offset + i] === byte)
  const ascii = (text: string) => Array.from(text, char => char.charCodeAt(0))

  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { contentType: 'image/png', inline: true }
  }
  if (startsWith([0xff, 0xd8, 0xff])) return { contentType: 'image/jpeg', inline: true }
  if (startsWith(ascii('GIF87a')) || startsWith(ascii('GIF89a'))) {
    return { contentType: 'image/gif', inline: true }
  }
  if (startsWith(ascii('RIFF')) && startsWith(ascii('WEBP'), 8)) {
    return { contentType: 'image/webp', inline: true }
  }
  if (startsWith(ascii('%PDF-'))) return { contentType: 'application/pdf', inline: false }
  return null
}

export async function POST(request: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { features, paused } = await readSettings()
  if (!features.uploads || paused.includes(session.user.id)) {
    return NextResponse.json({ error: 'Uploads are off right now' }, { status: 403 })
  }

  if (request.body === null) {
    return NextResponse.json({ error: 'Request body is empty' }, { status: 400 })
  }

  // formData() buffers the whole body, so an oversized one must be refused before it is read.
  const contentLength = Number(request.headers.get('content-length'))
  if (
    !Number.isSafeInteger(contentLength) ||
    contentLength <= 0 ||
    request.headers.has('transfer-encoding')
  ) {
    return NextResponse.json({ error: 'Content-Length is required' }, { status: 411 })
  }
  if (contentLength > (MAX_FILE_MB + 1) * 1024 * 1024) {
    return NextResponse.json({ error: `File size exceeds ${MAX_FILE_MB}MB limit` }, { status: 413 })
  }

  if (!/^multipart\/form-data;/i.test(request.headers.get('content-type') ?? '')) {
    return NextResponse.json({ error: 'Expected a file upload' }, { status: 415 })
  }
  const formData = await request.formData().catch(() => null)
  if (!formData) return NextResponse.json({ error: 'Invalid upload' }, { status: 400 })
  try {
    const file = formData.get('file')

    if (!(file instanceof File) || !file.size || Array.from(formData.keys()).length !== 1) {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 })
    }

    const sizeMb = file.size / (1024 * 1024)
    if (file.size > contentLength || sizeMb > MAX_FILE_MB) {
      return NextResponse.json(
        { error: `File size exceeds ${MAX_FILE_MB}MB limit` },
        { status: 413 }
      )
    }

    const buffer = new Uint8Array(await file.slice(0, 12).arrayBuffer())

    const detected = detectUploadType(buffer)
    if (
      !detected ||
      (file.type && file.type !== 'application/octet-stream' && file.type !== detected.contentType)
    ) {
      return NextResponse.json(
        { error: 'Only PNG, JPEG, WebP, GIF images and PDFs are supported right now' },
        { status: 415 }
      )
    }

    const store = getAccessStore()
    if (!store) return NextResponse.json({ error: 'Upload unavailable' }, { status: 503 })
    if (!(await reserveUpload(store, session.user.id, file.size))) {
      return NextResponse.json({ error: 'Upload limit reached. Try again later.' }, { status: 429 })
    }
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80) || 'upload'
    const id = nanoid()
    const url = new URL(uploadPath, process.env.NEXTAUTH_URL || request.url)
    url.searchParams.set('id', id)
    await storeUpload({
      key: uploadKey(session.user.id, id),
      body: file,
      httpMetadata: {
        contentType: detected.contentType,
        contentDisposition: `${detected.inline ? 'inline' : 'attachment'}; filename="${safeName}"`,
      },
      customMetadata: { uploader: session.user.id, originalName: safeName },
    })

    return NextResponse.json({
      url: url.href,
      contentType: detected.contentType,
      name: safeName,
    })
  } catch (error) {
    console.error('File upload failed', error)
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const id = fileId(url)
  if (!id) return new Response(null, { status: 404 })
  let key = modelReadKey(url)
  if (!key) {
    const session = await auth()
    if (!session?.user.id) return new Response(null, { status: 401 })
    key = uploadKey(session.user.id, id)
  }
  const object = await readUpload(key)
  if (!object) return new Response(null, { status: 404 })
  if (Number(object.customMetadata?.expires) <= Date.now()) {
    await deleteUpload(key)
    return new Response(null, { status: 410 })
  }
  const contentType = object.httpMetadata?.contentType ?? 'application/octet-stream'
  const disposition = object.httpMetadata?.contentDisposition ?? 'attachment'
  const shown = contentType === 'application/pdf' && url.searchParams.get('view') === '1'
  return new Response(object.body, {
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': shown ? disposition.replace(/^attachment/, 'inline') : disposition,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

export async function DELETE(request: Request) {
  const session = await auth()
  if (!session?.user.id) return new Response(null, { status: 401 })
  const id = fileId(new URL(request.url))
  if (!id) return new Response(null, { status: 404 })
  await deleteUpload(uploadKey(session.user.id, id))
  return new Response(null, { status: 204 })
}
