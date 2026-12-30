import { createSecretKeyring, decryptSecret, encryptSecret, importSecretKey } from './secret-crypto'

const KEY_BYTES = 32
const AAD_PREFIX = 'vtop:v1'
const KEY_ID_DOMAIN = 'vtop-credentials-key-id:v1:'
const DEV_KEY_DOMAIN = 'the-everything-assistant:vtop-credentials:dev-key:v1:'

export class VTOPCredentialsConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'VTOPCredentialsConfigError'
  }
}

export class VTOPCredentialDecryptError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'VTOPCredentialDecryptError'
  }
}

export interface VTOPKey {
  version: number
  key: CryptoKey
}

export interface VTOPKeyring {
  current: VTOPKey
  previous: VTOPKey | null
}

export interface EncryptedVTOPPassword {
  ciphertext: string
  iv: string
  keyVersion: number
}

const subtle = () => globalThis.crypto.subtle
const encoder = new TextEncoder()

function vtopCredentialAad(userId: string, username: string) {
  return `${AAD_PREFIX}:${userId}:${username}`
}

async function keyFingerprint(raw: Uint8Array<ArrayBuffer>): Promise<number> {
  const domain = encoder.encode(KEY_ID_DOMAIN)
  const input = new Uint8Array(domain.length + raw.length)
  input.set(domain)
  input.set(raw, domain.length)
  const digest = new DataView(await subtle().digest('SHA-256', input))
  input.fill(0)
  return digest.getUint32(0) & 0x7fffffff || 1
}

export async function importVTOPKey(raw: Uint8Array<ArrayBuffer>): Promise<VTOPKey> {
  try {
    if (raw.length !== KEY_BYTES) {
      throw new VTOPCredentialsConfigError(`VTOP credentials key must be ${KEY_BYTES} bytes`)
    }
    const version = await keyFingerprint(raw)
    const key = await importSecretKey(raw)
    return { version, key }
  } finally {
    raw.fill(0)
  }
}

export async function createVTOPKeyring(keys: {
  current: string
  previous?: string | undefined
}): Promise<VTOPKeyring> {
  return createSecretKeyring(
    keys,
    'VTOP_CREDENTIALS_KEY',
    importVTOPKey,
    VTOPCredentialsConfigError
  )
}

async function deriveDevKey(seed: string): Promise<VTOPKey> {
  const digest = await subtle().digest('SHA-256', encoder.encode(`${DEV_KEY_DOMAIN}${seed}`))
  return importVTOPKey(new Uint8Array(digest))
}

export interface VTOPKeyEnv {
  VTOP_CREDENTIALS_KEY?: string | undefined
  VTOP_CREDENTIALS_KEY_PREVIOUS?: string | undefined
  NEXTAUTH_SECRET?: string | undefined
  NODE_ENV?: string | undefined
}

export async function loadVTOPKeyringFromEnv(env: VTOPKeyEnv): Promise<VTOPKeyring> {
  const current = env.VTOP_CREDENTIALS_KEY?.trim()
  if (current) {
    return createVTOPKeyring({ current, previous: env.VTOP_CREDENTIALS_KEY_PREVIOUS })
  }
  if (env.NODE_ENV === 'production') {
    throw new VTOPCredentialsConfigError(
      'VTOP_CREDENTIALS_KEY is not set: refusing to store or read VTOP credentials. ' +
        'Generate one with `openssl rand -base64 32` and add it to the deployment environment.'
    )
  }
  console.warn(
    '\n[vtop-credentials] WARNING: VTOP_CREDENTIALS_KEY is not set. Using an INSECURE derived ' +
      'development key. Never run like this in production; set VTOP_CREDENTIALS_KEY ' +
      '(`openssl rand -base64 32`).\n'
  )
  return { current: await deriveDevKey(env.NEXTAUTH_SECRET ?? ''), previous: null }
}

let cachedKeyring: { signature: string; keyring: Promise<VTOPKeyring> } | null = null

export function getVTOPKeyring(): Promise<VTOPKeyring> {
  const env: VTOPKeyEnv = {
    VTOP_CREDENTIALS_KEY: process.env.VTOP_CREDENTIALS_KEY,
    VTOP_CREDENTIALS_KEY_PREVIOUS: process.env.VTOP_CREDENTIALS_KEY_PREVIOUS,
    NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET,
    NODE_ENV: process.env.NODE_ENV,
  }
  const signature = [
    env.VTOP_CREDENTIALS_KEY,
    env.VTOP_CREDENTIALS_KEY_PREVIOUS,
    env.NEXTAUTH_SECRET,
    env.NODE_ENV,
  ].join('\u0000')
  if (cachedKeyring?.signature !== signature) {
    const keyring = loadVTOPKeyringFromEnv(env)
    keyring.catch(() => {
      if (cachedKeyring?.keyring === keyring) cachedKeyring = null
    })
    cachedKeyring = { signature, keyring }
  }
  return cachedKeyring.keyring
}

export function keyForVersion(keyring: VTOPKeyring, version: number): CryptoKey | null {
  if (keyring.current.version === version) return keyring.current.key
  if (keyring.previous?.version === version) return keyring.previous.key
  return null
}

export async function encryptVTOPPassword(
  keyring: VTOPKeyring,
  { userId, username, password }: { userId: string; username: string; password: string }
): Promise<EncryptedVTOPPassword> {
  const { key, version } = keyring.current
  const encrypted = await encryptSecret(key, vtopCredentialAad(userId, username), password)
  return { ...encrypted, keyVersion: version }
}

export async function decryptVTOPPassword(
  keyring: VTOPKeyring,
  record: { userId: string; username: string; ciphertext: string; iv: string; keyVersion: number }
): Promise<string> {
  const key = keyForVersion(keyring, record.keyVersion)
  if (!key) {
    throw new VTOPCredentialDecryptError(
      `no VTOP credentials key with version ${record.keyVersion} is configured ` +
        '(was VTOP_CREDENTIALS_KEY_PREVIOUS removed too early?)'
    )
  }
  try {
    return await decryptSecret(key, vtopCredentialAad(record.userId, record.username), record)
  } catch {
    throw new VTOPCredentialDecryptError('stored VTOP credential failed authentication')
  }
}
