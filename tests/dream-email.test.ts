import assert from 'node:assert/strict'
import test from 'node:test'
import { createMemoryAccessStore } from '../lib/access-state'
import { renderMail, readLink } from '../lib/dream/mail'
import { GET, POST } from '../app/api/hub/mail/route'
import { sendEmail, type EmailBinding } from '../lib/email/send'

test('mail preserves prose and case, escapes markup and reserves login quota', async t => {
  const env = process.env
  process.env = { ...env, EMAIL_DAILY_LIMIT: '8', NEXTAUTH_SECRET: 'test-only' }
  t.after(() => {
    process.env = env
  })
  const store = createMemoryAccessStore()
  const messages: Parameters<EmailBinding['send']>[0][] = []
  const binding: EmailBinding = {
    async send(message) {
      messages.push(message)
      return { messageId: 'local' }
    },
  }
  const body = 'a'.repeat(300) + '**SJT 402**\n\n<script>bad</script>\n\nlast line'
  const mail = renderMail({ subject: 'SJT', body }, 'opaque')
  assert.match(mail.html, /<strong>SJT 402<\/strong>/)
  assert.match(mail.text, /SJT 402[\s\S]*last line/)
  assert.doesNotMatch(mail.html, /<script>|gradient/)
  const stop = new URL(mail.headers['List-Unsubscribe'].slice(1, -1))
  assert.deepEqual(readLink(stop), { id: 'opaque', action: 'unsubscribe' })
  assert.equal(mail.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click')
  assert.match(await GET(new Request(stop)).text(), /method="post"/)
  assert.equal((await POST(new Request(stop, { method: 'POST' }))).status, 400)
  stop.searchParams.set('action', 'up')
  assert.equal(readLink(stop), null)
  for (let i = 0; i < 7; i++) {
    await sendEmail(store, 'briefing', 'one@example.com', 'SJT', mail, binding)
  }
  assert.equal(messages.length, 6)
  assert.deepEqual(messages[0]?.headers, mail.headers)
  assert.equal(await sendEmail(store, 'login', 'a@example.com', 'code', ['123'], binding), 'sent')
})

test('only provider quota errors pause the batch, and a missing binding disables delivery', async () => {
  const store = createMemoryAccessStore()
  const send = (binding: EmailBinding | null) =>
    sendEmail(store, 'login', 'one@example.com', 'code', ['123'], binding)
  assert.equal(await send(null), 'unavailable')
  for (const [code, result] of [
    ['E_DAILY_LIMIT_EXCEEDED', 'limited'],
    ['E_RATE_LIMIT_EXCEEDED', 'limited'],
    ['E_SENDER_DOMAIN_NOT_AVAILABLE', 'unavailable'],
    ['E_RECIPIENT_SUPPRESSED', 'unavailable'],
  ]) {
    const outcome = await send({
      async send() {
        throw Object.assign(new Error('fixture'), { code })
      },
    })
    assert.equal(outcome, result)
  }
})
