import { createHash, createHmac } from 'node:crypto'
import { nanoid } from 'nanoid'
import { hexEquals } from './code-hash'
import type { AccessStore } from './access-state'

export const uploadPath = '/api/files/upload'

const ownerOf = (userId: string) => createHash('sha256').update(userId).digest('hex')
const keyFor = (owner: string, file: string) =>
  file.length === 22 ? `temp/${owner}/${file}` : `${owner}/${file}`

export const temporaryId = () => 't' + nanoid()
export const uploadKey = (userId: string, file: string) => keyFor(ownerOf(userId), file)
export const uploadPrefixes = (userId: string) => [
  `${ownerOf(userId)}/`,
  `temp/${ownerOf(userId)}/`,
]

export const isUpload = (url: URL) =>
  url.pathname === uploadPath && url.origin === new URL(process.env.NEXTAUTH_URL!).origin

export function fileId(url: URL) {
  const id = url.searchParams.get('id')
  return id && /^t?[\w-]{21}$/.test(id) ? id : null
}

function signature(key: string, expires: string) {
  return createHmac('sha256', process.env.NEXTAUTH_SECRET)
    .update(`model-upload:v1:${key}:${expires}`)
    .digest('hex')
}

export function modelUploadUrl(url: URL, userId: string) {
  const file = fileId(url)
  if (!file || !isUpload(url)) {
    throw new Error('Invalid upload location')
  }
  const key = uploadKey(userId, file)
  const expires = String(Date.now() + 5 * 60_000)
  const signed = new URL(uploadPath, url.origin)
  signed.search = new URLSearchParams({
    id: file,
    owner: ownerOf(userId),
    expires,
    sig: signature(key, expires),
  }).toString()
  return signed
}

export function modelReadKey(url: URL) {
  const file = fileId(url)
  const owner = url.searchParams.get('owner') ?? ''
  const expires = url.searchParams.get('expires') ?? ''
  const sig = url.searchParams.get('sig') ?? ''
  if (
    !file ||
    !/^[a-f0-9]{64}$/.test(owner) ||
    !/^[a-f0-9]{64}$/.test(sig) ||
    !/^\d{13}$/.test(expires) ||
    Number(expires) <= Date.now()
  )
    return null
  const key = keyFor(owner, file)
  return hexEquals(sig, signature(key, expires)) ? key : null
}

export async function reserveUpload(store: AccessStore, user: string, bytes: number) {
  const files = await store
    .getByName(`upload-files:${user}`)
    .consumeWindow({ max: 20, windowSeconds: 3600 })
  return Boolean(
    files &&
    (await store.getByName(`upload-bytes:${user}`).consumeWindow(
      {
        max: 100 * 1024 * 1024,
        windowSeconds: 86400,
      },
      bytes
    ))
  )
}
