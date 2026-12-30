import assert from 'node:assert/strict'
import test from 'node:test'
import { dropUnreadableFiles } from '../app/api/chat/lib/linked-files'

const ask = (...urls: string[]) => [
  {
    id: '1',
    role: 'user' as const,
    content: 'summarise these',
    attachments: urls.map(url => ({
      url,
      name: url.split('/').pop()!,
      contentType: 'application/pdf',
    })),
  },
]
const site = (async (url: string) => {
  if (url.includes('gone')) return new Response('no', { status: 404 })
  if (url.includes('login')) return new Response('', { headers: { 'content-type': 'text/html' } })
  if (url.includes('down')) throw new TypeError('fetch failed')
  return new Response('%PDF', { headers: { 'content-type': 'application/pdf' } })
}) as typeof fetch

test('a dead link is left out and named, and the readable file stays', async () => {
  const [message] = await dropUnreadableFiles(
    ask(
      'https://a.test/ok.pdf',
      'https://a.test/gone.pdf',
      'https://a.test/login.pdf',
      'https://a.test/down.pdf'
    ),
    site
  )
  assert.deepEqual(
    message?.attachments?.map(file => file.name),
    ['ok.pdf']
  )
  assert.match(message!.content, /could not be opened.*gone\.pdf, login\.pdf, down\.pdf/)
})

test('private addresses are never fetched', async () => {
  const [message] = await dropUnreadableFiles(ask('http://127.0.0.1/a.pdf'), async () => {
    throw assert.fail('fetched')
  })
  assert.deepEqual(message?.attachments, [])
})

test('messages with readable files are unchanged', async () => {
  const messages = ask('https://a.test/ok.pdf')
  assert.deepEqual(await dropUnreadableFiles(messages, site), messages)
})
