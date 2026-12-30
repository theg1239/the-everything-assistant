import { base64ToBytes, decryptSecret, encryptSecret, importSecretKey } from './secret-crypto'

const aad = (userId: string) => `mfa:totp:v1:${userId}`

function key() {
  const value = process.env.MFA_SECRETS_KEY?.trim()
  if (!value) throw new Error('MFA_SECRETS_KEY is required')
  return importSecretKey(base64ToBytes(value))
}

export async function encryptTotpSecret(userId: string, secret: string) {
  const { iv, ciphertext } = await encryptSecret(await key(), aad(userId), secret)
  return `enc1$${iv}$${ciphertext}`
}

export async function readTotpSecret(userId: string, stored: string) {
  if (/^[A-Z2-7]+=*$/i.test(stored)) return stored
  const [version, iv, ciphertext, extra] = stored.split('$')
  if (version !== 'enc1' || !iv || !ciphertext || extra !== undefined) {
    throw new Error('Invalid authenticator secret format')
  }
  return decryptSecret(await key(), aad(userId), { iv, ciphertext })
}
