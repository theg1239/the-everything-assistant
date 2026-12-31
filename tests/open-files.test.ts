import assert from 'node:assert/strict'
import test from 'node:test'
import { PDFDocument } from 'pdf-lib'
import { prepareFinalMessages } from '../app/api/chat/lib/message-prep'
import type { StoredMessage } from '../lib/chat-message'
import { documentsTool } from '../lib/papers/documents-tool'
import { Unreadable, type FilePart } from '../lib/papers/read'
import { scannedPages } from '../lib/papers/scan'
import { withSmallFiles } from '../lib/smaller-files'

const jpeg = Uint8Array.from(
  Buffer.from(
    '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z',
    'base64'
  )
)

async function pdf(draw: (file: PDFDocument) => Promise<void>) {
  const file = await PDFDocument.create()
  await draw(file)
  return file.save()
}

test('a scan is read as its own pictures, and a typed page stays a pdf', async () => {
  const scan = await pdf(async file => {
    const image = await file.embedJpg(jpeg)
    for (let i = 0; i < 2; i++)
      file.addPage([595, 842]).drawImage(image, { x: 0, y: 0, width: 595, height: 842 })
  })
  assert.deepEqual(
    (await scannedPages(scan))?.map(page => Uint8Array.from(page)),
    [jpeg, jpeg]
  )
  const centred = await pdf(async file => {
    const image = await file.embedJpg(jpeg)
    file.addPage([595, 842]).drawImage(image, { x: 60, y: 0, width: 470, height: 842 })
  })
  assert.equal((await scannedPages(centred))?.length, 1)
  const typed = await pdf(async file => {
    const page = file.addPage([595, 842])
    page.drawImage(await file.embedJpg(jpeg), { x: 0, y: 800, width: 120, height: 40 })
    page.drawText('1. Define a mutex.')
  })
  assert.equal(await scannedPages(typed), null)
  assert.equal(await scannedPages(Buffer.from('%PDF-broken')), null)
})

const page: FilePart = { type: 'file', mediaType: 'image/jpeg', data: { type: 'data', data: jpeg } }
const a = 'https://a.test/1.pdf'
const b = 'https://a.test/2.pdf'

test('the model gets the files themselves, and the chat keeps only their links', async () => {
  let opens = 0
  const files = documentsTool('me', async url => {
    opens++
    if (url === b) throw new Unreadable('the file has expired')
    return [page]
  })
  const output = await files.execute!(
    { urls: [a, b] },
    { toolCallId: '1', messages: [], context: {} }
  )
  const missed = [{ url: b, reason: 'the file has expired' }]
  assert.deepEqual(output, { success: true, files: [a], missed })
  assert.ok('files' in output)
  const shown = await files.toModelOutput!({ toolCallId: '1', input: { urls: [a, b] }, output })
  assert.deepEqual(shown, {
    type: 'content',
    value: [
      { type: 'text', text: `file ${a}` },
      page,
      { type: 'text', text: JSON.stringify({ missed }) },
    ],
  })
  assert.equal(opens, 2)
})

const reading = (id: string, url: string): StoredMessage => ({
  id,
  role: 'assistant',
  content: 'read it',
  toolInvocations: [
    {
      toolCallId: id,
      toolName: 'readDocuments',
      args: { urls: [url] },
      result: { success: true, files: [url] },
      state: 'result',
    },
  ],
})

test('later turns still have the files opened last', async () => {
  const opened: string[] = []
  const readDocuments = documentsTool('me', async url => {
    opened.push(url)
    return [page]
  })
  const messages = await prepareFinalMessages(
    [reading('1', a), reading('2', b), { id: 'q', role: 'user', content: 'and question 3?' }],
    { readDocuments }
  )
  const outputs = messages.flatMap(message =>
    message.role === 'tool'
      ? message.content.flatMap(part => (part.type === 'tool-result' ? [part.output] : []))
      : []
  )
  assert.deepEqual(opened, [b])
  assert.deepEqual(
    outputs.map(({ type }) => type),
    ['text', 'content']
  )
})

test('files a lookup opened are sent small, and files a student attached are not', () => {
  const file = { type: 'input_file', file_data: 'data:' }
  const input = [
    { role: 'user', content: [file] },
    { type: 'function_call_output', call_id: '1', output: [file] },
  ]
  assert.deepEqual(JSON.parse(withSmallFiles(JSON.stringify({ input }))).input, [
    input[0],
    { ...input[1], output: [{ ...file, detail: 'low' }] },
  ])
})
