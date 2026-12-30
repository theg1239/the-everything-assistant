import type { PrismaClient } from '@/prisma/generated/client'
import {
  decryptVTOPPassword,
  encryptVTOPPassword,
  getVTOPKeyring,
  VTOPCredentialDecryptError,
  type VTOPKeyring,
} from './vtop-credential-crypto'
import {
  LEGACY_VTOP_COOKIE_MAX_AGE_MS,
  vtopCredentialInputSchema,
  type VTOPCredentialStatus,
} from './vtop-credential-schema'
import { decryptLegacyVTOPCookies } from './vtop-legacy-credentials'

export interface VTOPCredentials {
  username: string
  password: string
}

export interface VTOPCredentialRow {
  userId: string
  username: string
  ciphertext: string
  iv: string
  keyVersion: number
}

export interface VTOPCredentialRepository {
  find(userId: string): Promise<VTOPCredentialRow | null>
  upsert(row: VTOPCredentialRow): Promise<void>
  insertIfAbsent(row: VTOPCredentialRow): Promise<boolean>
  replaceIfUnchanged(expectedCiphertext: string, row: VTOPCredentialRow): Promise<boolean>
  delete(userId: string): Promise<void>
}

export class VTOPCredentialValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'VTOPCredentialValidationError'
  }
}

export interface LegacyVTOPCookies {
  credentialsCookie: string | null | undefined
  masterKeyCookie: string | null | undefined
}

export type LegacyImportResult =
  | { status: 'imported'; username: string }
  | {
      status: 'skipped'
      reason: 'absent' | 'existing' | 'undecryptable' | 'implausible' | 'invalid'
    }

const LEGACY_CLOCK_SKEW_MS = 5 * 60 * 1000
const LEGACY_COOKIE_MAX_AGE_WITH_SKEW = LEGACY_VTOP_COOKIE_MAX_AGE_MS + LEGACY_CLOCK_SKEW_MS

function isPlausibleLegacyImport({
  savedAt,
  userCreatedAt,
  now,
}: {
  savedAt: number
  userCreatedAt: Date
  now: number
}): boolean {
  if (!Number.isFinite(savedAt)) return false
  if (savedAt > now + LEGACY_CLOCK_SKEW_MS) return false
  if (now - savedAt > LEGACY_COOKIE_MAX_AGE_WITH_SKEW) return false
  return savedAt >= userCreatedAt.getTime() - LEGACY_CLOCK_SKEW_MS
}

export interface VTOPCredentialStoreDeps {
  repository: VTOPCredentialRepository
  keyring: () => Promise<VTOPKeyring>
  now?: () => number
  logger?: Pick<Console, 'warn' | 'error'>
}

function errorName(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : 'unknown error'
}

export function createVTOPCredentialStore({
  repository,
  keyring,
  now = Date.now,
  logger = console,
}: VTOPCredentialStoreDeps) {
  async function encryptRow(userId: string, credentials: VTOPCredentials) {
    const encrypted = await encryptVTOPPassword(await keyring(), { userId, ...credentials })
    return { userId, username: credentials.username, ...encrypted }
  }

  async function save(userId: string, input: unknown): Promise<{ username: string }> {
    const parsed = vtopCredentialInputSchema.safeParse(input)
    if (!parsed.success) {
      throw new VTOPCredentialValidationError(
        parsed.error.issues[0]?.message ?? 'Invalid VTOP credentials.'
      )
    }
    await repository.upsert(await encryptRow(userId, parsed.data))
    return { username: parsed.data.username }
  }

  async function get(userId: string): Promise<VTOPCredentials | null> {
    const row = await repository.find(userId)
    if (!row) return null
    const ring = await keyring()
    let password: string
    try {
      password = await decryptVTOPPassword(ring, row)
    } catch (error) {
      if (!(error instanceof VTOPCredentialDecryptError)) throw error
      logger.error(
        `[vtop-credentials] cannot decrypt credentials for user ${userId}: ${error.message}`
      )
      return null
    }
    const credentials = { username: row.username, password }
    if (row.keyVersion !== ring.current.version) {
      try {
        await repository.replaceIfUnchanged(row.ciphertext, await encryptRow(userId, credentials))
      } catch (error) {
        logger.warn(
          `[vtop-credentials] re-encryption after key rotation failed: ${errorName(error)}`
        )
      }
    }
    return credentials
  }

  async function status(userId: string): Promise<VTOPCredentialStatus> {
    const row = await repository.find(userId)
    return row ? { linked: true, username: row.username } : { linked: false }
  }

  async function remove(userId: string): Promise<void> {
    await repository.delete(userId)
  }

  async function importLegacy(
    userId: string,
    cookies: LegacyVTOPCookies,
    user: { createdAt: Date }
  ): Promise<LegacyImportResult> {
    if (!cookies.credentialsCookie || !cookies.masterKeyCookie) {
      return { status: 'skipped', reason: 'absent' }
    }
    if (await repository.find(userId)) return { status: 'skipped', reason: 'existing' }
    const legacy = decryptLegacyVTOPCookies(cookies.credentialsCookie, cookies.masterKeyCookie)
    if (!legacy) return { status: 'skipped', reason: 'undecryptable' }
    if (
      !isPlausibleLegacyImport({
        savedAt: legacy.savedAt,
        userCreatedAt: user.createdAt,
        now: now(),
      })
    ) {
      return { status: 'skipped', reason: 'implausible' }
    }
    const parsed = vtopCredentialInputSchema.safeParse({
      username: legacy.username,
      password: legacy.password,
    })
    if (!parsed.success) return { status: 'skipped', reason: 'invalid' }
    const inserted = await repository.insertIfAbsent(await encryptRow(userId, parsed.data))
    return inserted
      ? { status: 'imported', username: parsed.data.username }
      : { status: 'skipped', reason: 'existing' }
  }

  return { save, get, status, remove, importLegacy }
}

export type VTOPCredentialStore = ReturnType<typeof createVTOPCredentialStore>

export function createPrismaVTOPCredentialRepository(
  prisma: Pick<PrismaClient, 'vTOPCredential' | 'campusSync' | '$transaction'>
): VTOPCredentialRepository {
  const select = { userId: true, username: true, ciphertext: true, iv: true, keyVersion: true }
  return {
    find: userId => prisma.vTOPCredential.findUnique({ where: { userId }, select }),
    async upsert(row) {
      const { userId, ...data } = row
      await prisma.$transaction([
        prisma.vTOPCredential.upsert({ where: { userId }, create: row, update: data }),
        prisma.campusSync.updateMany({
          where: { userId },
          data: { pausedAt: null, claimedAt: null, errors: {}, updatedAt: new Date(0) },
        }),
      ])
    },
    async insertIfAbsent(row) {
      const { count } = await prisma.vTOPCredential.createMany({
        data: [row],
        skipDuplicates: true,
      })
      return count === 1
    },
    async replaceIfUnchanged(expectedCiphertext, row) {
      const { userId, ...data } = row
      const { count } = await prisma.vTOPCredential.updateMany({
        where: { userId, ciphertext: expectedCiphertext },
        data,
      })
      return count === 1
    },
    async delete(userId) {
      await prisma.$transaction([
        prisma.vTOPCredential.deleteMany({ where: { userId } }),
        prisma.campusSync.deleteMany({ where: { userId } }),
      ])
    },
  }
}

let defaultStore: VTOPCredentialStore | null = null

export function getVTOPCredentialStore(): VTOPCredentialStore {
  if (!defaultStore) {
    let repository: Promise<VTOPCredentialRepository> | null = null
    const repo = () =>
      (repository ??= import('./prisma').then(({ prisma }) =>
        createPrismaVTOPCredentialRepository(prisma)
      ))
    defaultStore = createVTOPCredentialStore({
      keyring: getVTOPKeyring,
      repository: {
        find: async userId => (await repo()).find(userId),
        upsert: async row => (await repo()).upsert(row),
        insertIfAbsent: async row => (await repo()).insertIfAbsent(row),
        replaceIfUnchanged: async (expected, row) =>
          (await repo()).replaceIfUnchanged(expected, row),
        delete: async userId => (await repo()).delete(userId),
      },
    })
  }
  return defaultStore
}

export function saveVTOPCredentials(
  userId: string,
  credentials: { username: string; password: string }
): Promise<{ username: string }> {
  return getVTOPCredentialStore().save(userId, credentials)
}

export function getVTOPCredentialsForUser(userId: string): Promise<VTOPCredentials | null> {
  return getVTOPCredentialStore().get(userId)
}

export function deleteVTOPCredentials(userId: string): Promise<void> {
  return getVTOPCredentialStore().remove(userId)
}

export function hasVTOPCredentials(userId: string): Promise<VTOPCredentialStatus> {
  return getVTOPCredentialStore().status(userId)
}
