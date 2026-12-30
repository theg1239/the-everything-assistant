import type { LanguageModelMiddleware } from 'ai'
import { readUpload } from '@/lib/upload-storage'
import { fileId, uploadKey } from './upload-access'
import { readWord } from './word-file'

type Prompt = Parameters<
  NonNullable<LanguageModelMiddleware['transformParams']>
>[0]['params']['prompt']
type UserParts = Extract<Prompt[number], { role: 'user' }>['content']

export async function wordParts(url: URL, userId: string): Promise<UserParts> {
  const id = fileId(url)
  const upload = id && (await readUpload(uploadKey(userId, id)))
  const name = (upload && upload.customMetadata?.originalName) || 'document.docx'
  try {
    if (!upload) throw new Error('missing')
    const word = readWord(new Uint8Array(await new Response(upload.body).arrayBuffer()))
    if (!word) throw new Error('unreadable')
    return [
      { type: 'text', text: `[file: ${name}]\n${word.text || 'it has no text'}\n[end of file]` },
      ...word.pictures.map(({ data, mediaType }) => ({
        type: 'file' as const,
        data: { type: 'data' as const, data },
        mediaType,
      })),
    ]
  } catch (error) {
    console.error('Could not read a Word file', error instanceof Error ? error.message : error)
    return [{ type: 'text', text: `[file: ${name}] could not be opened. tell the user.` }]
  }
}
