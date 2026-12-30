import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { createMemoryAccessStore } from '../lib/access-state'
import { checkSignInCode, emailAddress, nameFromEmail, sendSignInCode } from '../lib/email-sign-in'

const email = 'asha.rao2023@example.test'

function setUp(t: TestContext) {
  const env = process.env
  process.env = { ...env, MFA_BACKUP_CODE_PEPPER: 'test' }
  t.after(() => {
    process.env = env
  })
  const kv = createMemoryAccessStore()
  const codes: string[] = []
  const send = async (to = email, held?: string) =>
    sendSignInCode(
      kv,
      { email: to, ip: '192.0.2.1', held },
      {
        async send(message) {
          codes.push(message.text.match(/\d{6}/)![0])
          return { messageId: 'local' }
        },
      }
    )
  return { kv, codes, send }
}

test('a code signs in once, only for its address and only in the browser that asked', async t => {
  const { kv, codes, send } = setUp(t)
  const issued = await send()
  assert.ok(typeof issued === 'object')
  const code = codes[0]!
  const { ticket } = issued
  assert.equal(await checkSignInCode(kv, { email, ticket: 'someone-else', code }), 'wrong')
  assert.equal(await checkSignInCode(kv, { email: 'b@example.test', ticket, code }), 'wrong')
  assert.equal(await checkSignInCode(kv, { email, ticket, code }), 'ok')
  assert.equal(await checkSignInCode(kv, { email, ticket, code }), 'wrong')
})

test('guessing stops after five tries, even with the right code next', async t => {
  const { kv, codes, send } = setUp(t)
  const issued = await send()
  assert.ok(typeof issued === 'object')
  const wrong = codes[0] === '111111' ? '222222' : '111111'
  for (let i = 0; i < 5; i++)
    assert.equal(await checkSignInCode(kv, { email, ticket: issued.ticket, code: wrong }), 'wrong')
  assert.equal(
    await checkSignInCode(kv, { email, ticket: issued.ticket, code: codes[0]! }),
    'limited'
  )
})

test('asking twice keeps the first code, and only for the browser that has it', async t => {
  const { codes, send } = setUp(t)
  const issued = await send()
  assert.ok(typeof issued === 'object')
  assert.deepEqual(await send(email, issued.ticket), issued)
  assert.equal(await send(), 'cooldown')
  assert.equal(await send(email, 'x.0000'), 'cooldown')
  assert.equal(codes.length, 1)
})

test('addresses are compared without case or spaces, and give a readable name', () => {
  assert.equal(emailAddress.parse('  Asha.Rao2023@Example.test '), email)
  assert.equal(emailAddress.safeParse('asha').success, false)
  assert.equal(nameFromEmail(email), 'asha rao')
  assert.equal(nameFromEmail('23@example.test'), null)
})
