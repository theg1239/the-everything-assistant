import { createSecretKeyring, decryptSecret, encryptSecret, importSecretKey } from './secret-crypto'

const aad = (userId: string, tokenHash?: string) =>
  tokenHash ? `mfa:setup:v1:${userId}:${tokenHash}` : `mfa:totp:v1:${userId}`

function keyring() {
  return createSecretKeyring(
    { current: process.env.MFA_SECRETS_KEY ?? '', previous: process.env.MFA_SECRETS_KEY_PREVIOUS },
    'MFA_SECRETS_KEY',
    importSecretKey
  )
}

export async function canEncryptTotpSecret() {
  return keyring().then(
    () => true,
    () => false
  )
}

async function seal(key: CryptoKey, context: string, secret: string) {
  const { iv, ciphertext } = await encryptSecret(key, context, secret)
  return `enc1$${iv}$${ciphertext}`
}

export async function encryptTotpSecret(userId: string, secret: string, tokenHash?: string) {
  return seal((await keyring()).current, aad(userId, tokenHash), secret)
}

export async function readTotpSecret(userId: string, stored: string, tokenHash?: string) {
  if (!tokenHash && /^[A-Z2-7]+=*$/i.test(stored)) {
    const keys = await keyring().catch(() => null)
    return { secret: stored, replacement: keys && (await seal(keys.current, aad(userId), stored)) }
  }
  const [version, iv, ciphertext, extra] = stored.split('$')
  if (version !== 'enc1' || !iv || !ciphertext || extra !== undefined) {
    throw new Error('Invalid authenticator secret format')
  }
  const { current, previous } = await keyring()
  const context = aad(userId, tokenHash)
  const record = { iv, ciphertext }
  let secret: string
  try {
    secret = await decryptSecret(current, context, record)
    if (!tokenHash) return { secret, replacement: null }
  } catch (error) {
    if (!previous) throw error
    secret = await decryptSecret(previous, context, record)
  }
  // Pending secrets lose their session binding only when promoted to the enrolled factor.
  return { secret, replacement: await seal(current, aad(userId), secret) }
}
