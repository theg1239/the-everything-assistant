import { NextResponse } from 'next/server'
import { storeUpload } from '@/lib/upload-storage'
import { nanoid } from 'nanoid'
import { auth } from '@/lib/auth'

const MAX_FILE_MB = 25

type UploadType = { contentType: string; inline: boolean }

/**
 * Content type from the file's magic bytes; the client-claimed type is not
 * trusted. Only raster images are served inline; PDFs are served as attachments.
 * Everything else (SVG, HTML, ...) is rejected: the bucket is public.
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

  if (request.body === null) {
    return NextResponse.json({ error: 'Request body is empty' }, { status: 400 })
  }

  // formData() buffers the whole body, so an oversized one must be refused before it is read.
  const contentLength = Number(request.headers.get('content-length'))
  if (!contentLength) {
    return NextResponse.json({ error: 'Content-Length is required' }, { status: 411 })
  }
  if (contentLength > (MAX_FILE_MB + 1) * 1024 * 1024) {
    return NextResponse.json({ error: `File size exceeds ${MAX_FILE_MB}MB limit` }, { status: 413 })
  }

  try {
    const formData = await request.formData()
    const file = formData.get('file')

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 })
    }

    const sizeMb = file.size / (1024 * 1024)
    if (sizeMb > MAX_FILE_MB) {
      return NextResponse.json({ error: `File size exceeds ${MAX_FILE_MB}MB limit` }, { status: 400 })
    }

    const arrayBuffer = await file.arrayBuffer()
    const buffer = new Uint8Array(arrayBuffer)

    const detected = detectUploadType(buffer)
    if (!detected) {
      return NextResponse.json(
        { error: 'Only PNG, JPEG, WebP, GIF images and PDFs are supported right now' },
        { status: 415 }
      )
    }

    const safeName = file.name?.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80) || 'upload'
    const key = `${session.user.id}/${Date.now()}-${nanoid()}-${safeName}`

    const url = await storeUpload({
      key,
      body: arrayBuffer,
      httpMetadata: {
        contentType: detected.contentType,
        contentDisposition: `${detected.inline ? 'inline' : 'attachment'}; filename="${safeName}"`,
      },
      customMetadata: { uploader: session.user.id, originalName: safeName },
    })

    return NextResponse.json({
      url,
      key,
      contentType: detected.contentType,
      name: safeName,
    })
  } catch (error) {
    console.error('File upload failed', error)
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
  }
}
