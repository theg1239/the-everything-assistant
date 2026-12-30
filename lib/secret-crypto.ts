const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })
const IV_BYTES = 12

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

/** Strict standard-alphabet base64 decode; throws on anything else. */
export function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(value) || value.length % 4 !== 0) {
    throw new TypeError('invalid base64')
  }
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export async function createSecretKeyring<T>(
  keys: { current: string; previous?: string },
  name: string,
  importKey: (raw: Uint8Array<ArrayBuffer>) => Promise<T>,
  ConfigError: new (message: string) => Error = Error
) {
  function decode(value: string, label: string) {
    let raw: Uint8Array<ArrayBuffer>
    try {
      raw = base64ToBytes(value)
    } catch {
      throw new ConfigError(`${label} is not valid base64`)
    }
    if (raw.length !== 32) {
      raw.fill(0)
      throw new ConfigError(`${label} must decode to 32 bytes`)
    }
    return importKey(raw)
  }

  const value = keys.current.trim()
  const current = await decode(value, name)
  const old = keys.previous?.trim()
  const previous = old && old !== value ? await decode(old, `${name}_PREVIOUS`) : null
  return { current, previous }
}

export async function importSecretKey(raw: Uint8Array<ArrayBuffer>) {
  try {
    if (raw.length !== 32) throw new Error('Expected a 32-byte encryption key')
    return await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
  } finally {
    raw.fill(0)
  }
}

export async function encryptSecret(key: CryptoKey, aad: string, value: string) {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const plaintext = encoder.encode(value)
  try {
    const ciphertext = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: encoder.encode(aad) },
      key,
      plaintext
    )
    return { ciphertext: bytesToBase64(new Uint8Array(ciphertext)), iv: bytesToBase64(iv) }
  } finally {
    plaintext.fill(0)
  }
}

export async function decryptSecret(
  key: CryptoKey,
  aad: string,
  record: { iv: string; ciphertext: string }
) {
  const iv = base64ToBytes(record.iv)
  if (iv.length !== IV_BYTES) throw new Error('Invalid IV')
  const plaintext = new Uint8Array(
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: encoder.encode(aad) },
      key,
      base64ToBytes(record.ciphertext)
    )
  )
  try {
    return decoder.decode(plaintext)
  } finally {
    plaintext.fill(0)
  }
}
