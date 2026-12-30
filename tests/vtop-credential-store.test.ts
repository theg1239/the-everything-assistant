import { base64ToBytes, bytesToBase64 } from '../lib/secret-crypto'
import assert from 'node:assert/strict'
import test, { mock } from 'node:test'
import CryptoJS from 'crypto-js'
import {
  createVTOPKeyring,
  decryptVTOPPassword,
  encryptVTOPPassword,
  loadVTOPKeyringFromEnv,
  VTOPCredentialDecryptError,
  VTOPCredentialsConfigError,
  type VTOPKeyring,
} from '../lib/vtop-credential-crypto'
import {
  createVTOPCredentialStore,
  VTOPCredentialValidationError,
  type VTOPCredentialRepository,
  type VTOPCredentialRow,
} from '../lib/vtop-credential-store'
import { decryptLegacyVTOPCookies } from '../lib/vtop-legacy-credentials'

const KEY_A = Buffer.alloc(32, 0xa1).toString('base64')
const KEY_B = Buffer.alloc(32, 0xb2).toString('base64')
const DAY = 24 * 60 * 60 * 1000
const NOW = Date.UTC(2026, 10, 2)
const PASSWORD = 's3cret Pässword!'

function memoryRepository() {
  const rows = new Map<string, VTOPCredentialRow>()
  const repository: VTOPCredentialRepository = {
    find: async userId => {
      const row = rows.get(userId)
      return row ? { ...row } : null
    },
    upsert: async row => {
      rows.set(row.userId, { ...row })
    },
    insertIfAbsent: async row => {
      if (rows.has(row.userId)) return false
      rows.set(row.userId, { ...row })
      return true
    },
    replaceIfUnchanged: async (expected, row) => {
      if (rows.get(row.userId)?.ciphertext !== expected) return false
      rows.set(row.userId, { ...row })
      return true
    },
    delete: async userId => {
      rows.delete(userId)
    },
  }
  return { rows, repository }
}

const silentLogger = { warn: () => undefined, error: () => undefined }

function storeWith(keyring: VTOPKeyring, repository: VTOPCredentialRepository, now = NOW) {
  return createVTOPCredentialStore({
    repository,
    keyring: async () => keyring,
    now: () => now,
    logger: silentLogger,
  })
}

function legacyCookies(username: string, password: string, timestamp: number) {
  const masterKey = CryptoJS.lib.WordArray.random(256 / 8).toString()
  const encryptedPassword = CryptoJS.AES.encrypt(password, masterKey).toString()
  return {
    credentialsCookie: encodeURIComponent(
      JSON.stringify({ username, encryptedPassword, timestamp })
    ),
    masterKeyCookie: encodeURIComponent(masterKey),
  }
}

test('store encrypts at rest with a fresh IV, never exposes password in status, and validates input', async () => {
  const keyring = await createVTOPKeyring({ current: KEY_A })
  const { repository, rows } = memoryRepository()
  const store = storeWith(keyring, repository)

  assert.deepEqual(await store.status('u1'), { linked: false })
  assert.equal(await store.get('u1'), null)

  assert.deepEqual(await store.save('u1', { username: ' 21BCE0001 ', password: PASSWORD }), {
    username: '21BCE0001',
  })
  const firstIv = rows.get('u1')?.iv
  assert.deepEqual(await store.status('u1'), { linked: true, username: '21BCE0001' })
  assert.deepEqual(await store.get('u1'), { username: '21BCE0001', password: PASSWORD })
  assert.ok(!JSON.stringify([...rows.values()]).includes(PASSWORD))

  // Re-saving uses a fresh IV; password whitespace is preserved; invalid inputs are rejected.
  await store.save('u1', { username: '21BCE0001', password: ' pw ' })
  assert.notEqual(rows.get('u1')?.iv, firstIv)
  assert.deepEqual(await store.get('u1'), { username: '21BCE0001', password: ' pw ' })
  await assert.rejects(
    store.save('u1', { username: '--debug', password: 'x' }),
    VTOPCredentialValidationError
  )
  await assert.rejects(
    store.save('u1', { username: '21BCE0001', password: '   ' }),
    VTOPCredentialValidationError
  )

  await store.remove('u1')
  assert.deepEqual(await store.status('u1'), { linked: false })
})

test('AAD binds ciphertext to the user and username', async () => {
  const keyring = await createVTOPKeyring({ current: KEY_A })
  const { repository, rows } = memoryRepository()
  const store = storeWith(keyring, repository)
  await store.save('victim', { username: '21BCE0001', password: PASSWORD })
  const victimRow = rows.get('victim')
  assert.ok(victimRow)

  rows.set('attacker', { ...victimRow, userId: 'attacker' })
  assert.equal(await store.get('attacker'), null)
  await assert.rejects(
    decryptVTOPPassword(keyring, { ...victimRow, userId: 'attacker' }),
    VTOPCredentialDecryptError
  )
  await assert.rejects(
    decryptVTOPPassword(keyring, { ...victimRow, username: '21BCE0002' }),
    VTOPCredentialDecryptError
  )
  assert.deepEqual(await store.get('victim'), { username: '21BCE0001', password: PASSWORD })
})

test('tampered ciphertext or IV fails authentication', async () => {
  const keyring = await createVTOPKeyring({ current: KEY_A })
  const record = { userId: 'u1', username: '21BCE0001' }
  const encrypted = await encryptVTOPPassword(keyring, { ...record, password: PASSWORD })

  const flip = (b64: string, index: number) => {
    const bytes = Buffer.from(b64, 'base64')
    bytes[index] = (bytes[index] ?? 0) ^ 0x01
    return bytes.toString('base64')
  }
  for (const broken of [
    { ...encrypted, ciphertext: flip(encrypted.ciphertext, 0) },
    { ...encrypted, iv: flip(encrypted.iv, 3) },
    { ...encrypted, ciphertext: 'not base64!' },
  ]) {
    await assert.rejects(
      decryptVTOPPassword(keyring, { ...record, ...broken }),
      VTOPCredentialDecryptError
    )
  }
})

test('key rotation re-encrypts old rows without overwriting a concurrently saved row', async () => {
  const oldRing = await createVTOPKeyring({ current: KEY_A })
  const rotatedRing = await createVTOPKeyring({ current: KEY_B, previous: KEY_A })
  const newOnlyRing = await createVTOPKeyring({ current: KEY_B })

  const { repository, rows } = memoryRepository()
  await storeWith(oldRing, repository).save('u1', { username: '21BCE0001', password: PASSWORD })
  // Without previous key, row is unreadable but preserved.
  assert.equal(await storeWith(newOnlyRing, repository).get('u1'), null)
  assert.ok(rows.has('u1'))

  // With previous key, reading decrypts and lazily re-encrypts to the current key.
  assert.deepEqual(await storeWith(rotatedRing, repository).get('u1'), {
    username: '21BCE0001',
    password: PASSWORD,
  })
  assert.equal(rows.get('u1')?.keyVersion, rotatedRing.current.version)
  assert.deepEqual(await storeWith(newOnlyRing, repository).get('u1'), {
    username: '21BCE0001',
    password: PASSWORD,
  })

  // Concurrent save during rotation wins over lazy re-encryption.
  const { repository: repo2 } = memoryRepository()
  await storeWith(oldRing, repo2).save('u1', { username: '21BCE0001', password: 'old' })
  const racing: VTOPCredentialRepository = {
    ...repo2,
    find: async userId => {
      const row = await repo2.find(userId)
      await storeWith(rotatedRing, repo2).save('u1', { username: '21BCE0001', password: 'new' })
      return row
    },
  }
  assert.equal((await storeWith(rotatedRing, racing).get('u1'))?.password, 'old')
  assert.equal((await storeWith(rotatedRing, repo2).get('u1'))?.password, 'new')
})

test('env keyring fails closed in production and rejects malformed keys', async () => {
  for (const env of [
    { NODE_ENV: 'production' },
    { NODE_ENV: 'production', VTOP_CREDENTIALS_KEY: Buffer.alloc(16).toString('base64') },
    { NODE_ENV: 'production', VTOP_CREDENTIALS_KEY: 'not base64 at all' },
    { NODE_ENV: 'production', VTOP_CREDENTIALS_KEY: KEY_A, VTOP_CREDENTIALS_KEY_PREVIOUS: 'short' },
  ]) {
    await assert.rejects(loadVTOPKeyringFromEnv(env), VTOPCredentialsConfigError)
  }

  const prod = await loadVTOPKeyringFromEnv({ NODE_ENV: 'production', VTOP_CREDENTIALS_KEY: KEY_A })
  assert.equal(prod.current.version, (await createVTOPKeyring({ current: KEY_A })).current.version)

  const warn = mock.method(console, 'warn', () => undefined)
  try {
    const dev1 = await loadVTOPKeyringFromEnv({ NODE_ENV: 'development', NEXTAUTH_SECRET: 's' })
    const dev2 = await loadVTOPKeyringFromEnv({ NODE_ENV: 'development', NEXTAUTH_SECRET: 's' })
    assert.equal(dev1.current.version, dev2.current.version)
  } finally {
    warn.mock.restore()
  }
})

test('legacy cookie decrypt reads static crypto-js fixture and rejects bad cookies', () => {
  const masterKeyCookie = 'df87be76611ec9ca059e0630ef3507fa95c6229c34684499cfb44eb8f742dc90'
  const credentialsCookie =
    '%7B%22username%22%3A%2221BCE0001%22%2C%22encryptedPassword%22%3A%22U2FsdGVkX1%2BHeV96ejqsrTf0j5osonpxHjf8Lk8AhFAAAWv23ApJYCL8U3xvU99h%22%2C%22timestamp%22%3A1767225600000%7D'

  assert.deepEqual(decryptLegacyVTOPCookies(credentialsCookie, masterKeyCookie), {
    username: '21BCE0001',
    password: PASSWORD,
    savedAt: 1767225600000,
  })
  assert.equal(
    decryptLegacyVTOPCookies(decodeURIComponent(credentialsCookie), masterKeyCookie)?.password,
    PASSWORD
  )
  assert.equal(decryptLegacyVTOPCookies(credentialsCookie, 'a'.repeat(64)), null)
  assert.equal(decryptLegacyVTOPCookies(undefined, masterKeyCookie), null)
  assert.equal(decryptLegacyVTOPCookies('%7Bnot json', masterKeyCookie), null)
})

test('legacy import populates an empty account and never overwrites existing or concurrent credentials', async () => {
  const keyring = await createVTOPKeyring({ current: KEY_A })
  const user = { createdAt: new Date(NOW - 100 * DAY) }

  // Empty account: imported.
  const { repository, rows } = memoryRepository()
  const store = storeWith(keyring, repository)
  const imported = await store.importLegacy('u1', legacyCookies('21BCE0001', PASSWORD, NOW - 10 * DAY), user)
  assert.deepEqual(imported, { status: 'imported', username: '21BCE0001' })
  assert.deepEqual(await store.get('u1'), { username: '21BCE0001', password: PASSWORD })

  // Existing credentials: never overwritten.
  const skipped = await store.importLegacy('u1', legacyCookies('22BAI0042', 'theirs', NOW - DAY), user)
  assert.deepEqual(skipped, { status: 'skipped', reason: 'existing' })
  assert.equal(rows.get('u1')?.username, '21BCE0001')

  // Concurrent link during import wins via atomic insert.
  const { repository: repo2, rows: rows2 } = memoryRepository()
  const racing: VTOPCredentialRepository = {
    ...repo2,
    insertIfAbsent: async row => {
      await storeWith(keyring, repo2).save('u1', { username: '22BAI0042', password: 'mine' })
      return repo2.insertIfAbsent(row)
    },
  }
  const raced = await storeWith(keyring, racing).importLegacy(
    'u1',
    legacyCookies('21BCE0001', 'theirs', NOW - DAY),
    user
  )
  assert.deepEqual(raced, { status: 'skipped', reason: 'existing' })
  assert.equal(rows2.get('u1')?.username, '22BAI0042')
})

test('legacy import skips cookies that cannot belong to this account or are invalid', async () => {
  const keyring = await createVTOPKeyring({ current: KEY_A })
  const createdAt = new Date(NOW - 30 * DAY)
  const cases: Array<
    [string, { credentialsCookie: string | undefined; masterKeyCookie: string | undefined }, string]
  > = [
    ['predates account', legacyCookies('21BCE0001', 'pw', NOW - 31 * DAY), 'implausible'],
    ['too old', legacyCookies('21BCE0001', 'pw', NOW - 91 * DAY), 'implausible'],
    ['future', legacyCookies('21BCE0001', 'pw', NOW + DAY), 'implausible'],
    ['bad username', legacyCookies('not a name', 'pw', NOW - DAY), 'invalid'],
    [
      'wrong key',
      { ...legacyCookies('21BCE0001', 'pw', NOW - DAY), masterKeyCookie: 'f'.repeat(64) },
      'undecryptable',
    ],
    ['absent', { credentialsCookie: undefined, masterKeyCookie: undefined }, 'absent'],
  ]
  for (const [label, cookies, reason] of cases) {
    const { repository, rows } = memoryRepository()
    const result = await storeWith(keyring, repository).importLegacy('u1', cookies, { createdAt })
    assert.deepEqual(result, { status: 'skipped', reason }, label)
    assert.equal(rows.size, 0, label)
  }
})
