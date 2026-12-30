import assert from 'node:assert/strict'
import Module from 'node:module'
import test from 'node:test'
import { generateSync } from 'otplib'
import { generateTOTPSecret } from '../lib/mfa'
import { encryptTotpSecret, readTotpSecret } from '../lib/mfa-secret'

const current = Buffer.alloc(32, 1).toString('base64')
const previous = Buffer.alloc(32, 2).toString('base64')
let token = 'a'
const user = {
  id: 'student',
  email: 'student@example.test',
  mfaEnabled: false,
  mfaMethod: 'authenticator',
  mfaSecret: null as string | null,
  tempMfaSecret: null as string | null,
  backupCodes: [],
}
const auth = async () => ({ user, mfa: { required: false } })
const db = {
  user: {
    findUnique: () => ({ ...user }),
    updateMany({ where, data }: { where: Partial<typeof user>; data: object }) {
      for (const field of ['mfaSecret', 'tempMfaSecret'] as const) {
        if (field in where && where[field] !== user[field]) return { count: 0 }
      }
      Object.assign(user, data)
      return { count: 1 }
    },
  },
  webAuthnCredential: { deleteMany() {} },
  session: {
    findMany: () =>
      ['a', 'b'].map(sessionToken => ({ sessionToken, expires: new Date(Date.now() + 60000) })),
    deleteMany() {},
  },
  securityLog: { create() {} },
}
const prisma = {
  ...db,
  $transaction: (run: (tx: typeof db) => Promise<unknown>) => run(db),
}

// Exercise the actions and routes with request cookies and an in-memory account.
function substitute(path: string, exports: object) {
  const id = require.resolve(path)
  const stub = new Module(id)
  stub.exports = exports
  stub.loaded = true
  require.cache[id] = stub
}
substitute('../lib/prisma', { prisma })
substitute('../lib/auth', { auth, authAllowingPendingMfa: auth })
substitute('next/headers', {
  cookies: () => ({ get: () => ({ value: token }) }),
  headers: () => new Headers(),
})

test.beforeEach(() => {
  process.env = {
    ...process.env,
    NODE_ENV: 'development',
    MFA_SECRETS_KEY: current,
    MFA_BACKUP_CODE_PEPPER: 'test',
  }
  delete process.env.MFA_SECRETS_KEY_PREVIOUS
  user.mfaEnabled = false
  user.tempMfaSecret = null
  token = 'a'
})

test('only the session that started setup can confirm or replace it', async () => {
  const { startMfa, confirmMfa } = await import('../app/actions/mfa')
  const input = { method: 'authenticator', changing: false } as const
  const started = await startMfa(input)
  assert.ok(started.ok && started.data.method === 'authenticator')
  const code = generateSync({ secret: started.data.manualEntryKey })
  token = 'b'
  assert.equal((await confirmMfa({ ...input, code })).ok, false)
  assert.equal((await startMfa(input)).ok, false)
  token = 'a'
  assert.equal((await confirmMfa({ ...input, code })).ok, true)
})

async function login(secret: string) {
  const { POST } = await import('../app/api/auth/mfa-verify/route')
  return POST(
    new Request('https://example.test/api/auth/mfa-verify', {
      method: 'POST',
      body: JSON.stringify({ code: generateSync({ secret }) }),
    })
  )
}

test('a successful login rotates the authenticator secret before the old key is removed', async () => {
  const secret = generateTOTPSecret()
  process.env.MFA_SECRETS_KEY = previous
  user.mfaEnabled = true
  user.mfaSecret = await encryptTotpSecret(user.id, secret)
  process.env.MFA_SECRETS_KEY = current
  process.env.MFA_SECRETS_KEY_PREVIOUS = previous
  assert.equal((await login(secret)).status, 200)
  delete process.env.MFA_SECRETS_KEY_PREVIOUS
  assert.equal((await readTotpSecret(user.id, user.mfaSecret)).secret, secret)
})

test('an invalid key disables setup but a legacy authenticator still signs in', async () => {
  const { GET } = await import('../app/api/user/mfa/route')
  user.mfaEnabled = true
  for (const badKey of ['invalid!', Buffer.alloc(16).toString('base64')]) {
    process.env.MFA_SECRETS_KEY = badKey
    user.mfaSecret = generateTOTPSecret()
    const status = await (await GET()).json()
    assert.equal(status.availability.authenticator, false)
    assert.equal((await login(user.mfaSecret)).status, 200)
  }
})
