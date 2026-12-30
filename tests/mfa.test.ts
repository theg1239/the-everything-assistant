import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test, { mock } from 'node:test'
import { createGuardrails, generateSync } from 'otplib'
import {
  findBackupCode,
  generateBackupCodes,
  generateTOTPSecret,
  hashBackupCodes,
  matchTOTP,
  verifyTOTP,
} from '../lib/mfa'

const PERIOD = 30
const NOW_SECONDS = 1_800_000_015
// 10-byte secret (16 base32 chars): otplib v12 default, still held by enrolled users.
const LEGACY_10_BYTE_SECRET = 'JBSWY3DPEHPK3PXP'
const LEGACY_GUARDRAILS = createGuardrails({ MIN_SECRET_BYTES: 10 })
const PEPPER = 'test-pepper-0123456789'

const codeAt = (secret: string, epochSeconds: number) =>
  generateSync({ secret, epoch: epochSeconds, period: PERIOD, guardrails: LEGACY_GUARDRAILS })

function atTime<T>(epochSeconds: number, fn: () => T): T {
  mock.timers.enable({ apis: ['Date'], now: epochSeconds * 1000 })
  try {
    return fn()
  } finally {
    mock.timers.reset()
  }
}

test('matchTOTP accepts ±1 step (including legacy 10-byte secrets) and rejects ±2 steps', () => {
  const currentStep = Math.floor(NOW_SECONDS / PERIOD)
  for (const secret of [generateTOTPSecret(), LEGACY_10_BYTE_SECRET]) {
    const currentCode = codeAt(secret, NOW_SECONDS)
    for (const [offset, expected] of [
      [-2, false],
      [-1, true],
      [0, true],
      [1, true],
      [2, false],
    ] as const) {
      const code = codeAt(secret, NOW_SECONDS + offset * PERIOD)
      if (!expected && code === currentCode) continue
      const matched = atTime(NOW_SECONDS, () => matchTOTP(code, secret))
      assert.deepEqual(matched, expected ? { timeStep: currentStep + offset } : null, `${offset}`)
    }
  }
})

test('verifyTOTP rejects malformed tokens and secrets without throwing', () => {
  const secret = generateTOTPSecret()
  const code = codeAt(secret, NOW_SECONDS)
  atTime(NOW_SECONDS, () => {
    for (const token of ['', '12345', '1234567', 'abcdef', '12 345', null, undefined, 123456]) {
      assert.equal(verifyTOTP(token as string, secret), false, JSON.stringify(token))
    }
    for (const badSecret of ['', 'not base32!', 'AAAA', '0189']) {
      assert.equal(verifyTOTP(code, badSecret), false, JSON.stringify(badSecret))
    }
  })
})

test('backup codes are peppered HMACs, verify case/format-insensitively, and require the right pepper', () => {
  const codes = generateBackupCodes(3)
  const hashed = hashBackupCodes(codes, PEPPER)

  for (const [index, code] of codes.entries()) {
    const stored = hashed[index] ?? ''
    assert.ok(!stored.includes(code))
    assert.notEqual(stored, createHash('sha256').update(code).digest('hex'))
    assert.deepEqual(findBackupCode(code, hashed, PEPPER), { index, legacy: false })
    assert.deepEqual(findBackupCode(code.toLowerCase(), hashed, PEPPER), { index, legacy: false })
    assert.deepEqual(findBackupCode(`${code.slice(0, 4)}-${code.slice(4)} `, hashed, PEPPER), {
      index,
      legacy: false,
    })
  }

  assert.equal(findBackupCode(codes[0] ?? '', hashed, 'other-pepper'), null)
  assert.equal(findBackupCode('00000000', hashed, PEPPER), null)
  assert.equal(findBackupCode('', hashed, PEPPER), null)
})

test('legacy unpeppered SHA-256 backup codes still verify and cannot match by presenting the hash', () => {
  const codes = generateBackupCodes(2)
  const legacyHash = createHash('sha256')
    .update(codes[0] ?? '')
    .digest('hex')
  const mixed = [legacyHash, ...hashBackupCodes([codes[1] ?? ''], PEPPER)]

  assert.deepEqual(findBackupCode((codes[0] ?? '').toLowerCase(), mixed, PEPPER), {
    index: 0,
    legacy: true,
  })
  assert.deepEqual(findBackupCode(codes[1] ?? '', mixed, PEPPER), { index: 1, legacy: false })
  assert.equal(findBackupCode(legacyHash, mixed, PEPPER), null)
})

test('authenticator secrets support legacy rows and reject a ciphertext moved to another user', async () => {
  const { encryptTotpSecret, readTotpSecret } = await import('../lib/mfa-secret')
  const original = process.env.MFA_SECRETS_KEY
  try {
    process.env.MFA_SECRETS_KEY = Buffer.alloc(32, 7).toString('base64')
    const { secret } = await readTotpSecret('a', LEGACY_10_BYTE_SECRET)
    const stored = await encryptTotpSecret('a', secret)
    assert.match(stored, /^enc1\$/)
    assert.ok(!stored.includes(secret))
    assert.equal((await readTotpSecret('a', stored)).secret, LEGACY_10_BYTE_SECRET)
    await assert.rejects(readTotpSecret('b', stored))
    delete process.env.MFA_SECRETS_KEY
    await assert.rejects(encryptTotpSecret('a', secret))
  } finally {
    if (original === undefined) delete process.env.MFA_SECRETS_KEY
    else process.env.MFA_SECRETS_KEY = original
  }
})
