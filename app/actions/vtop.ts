'use server'

import { headers } from 'next/headers'
import * as z from 'zod'
import { runAction, type Result } from '@/lib/action'
import { logSecurityEvent } from '@/lib/mfa'
import { expireLegacyVTOPCookies } from '@/lib/server-vtop-credentials'
import { enforceUserRateLimit, UserRateLimitError } from '@/lib/user-rate-limiter'
import {
  vtopCredentialInputSchema,
  type VTOPCredentialInput,
  type VTOPCredentialStatus,
} from '@/lib/vtop-credential-schema'
import { deleteVTOPCredentials, saveVTOPCredentials } from '@/lib/vtop-credential-store'

async function limitLink(userId: string) {
  try {
    await enforceUserRateLimit(userId)
    return null
  } catch (error) {
    return error instanceof UserRateLimitError
      ? ({ ok: false, code: 'limited', resetTime: error.resetTime } as const)
      : ({ ok: false, code: 'unavailable' } as const)
  }
}

export async function linkVtop(input: VTOPCredentialInput): Promise<Result<VTOPCredentialStatus>> {
  return runAction(
    { role: 'user', schema: vtopCredentialInputSchema, limit: limitLink },
    input,
    async ({ id }, credentials) => {
      try {
        const { username } = await saveVTOPCredentials(id, credentials)
        await expireLegacyVTOPCookies()
        await logSecurityEvent(id, 'vtop_credentials_linked', {}, { headers: await headers() })
        return { ok: true, data: { linked: true, username } }
      } catch {
        return { ok: false, code: 'unavailable' }
      }
    }
  )
}

export async function unlinkVtop(): Promise<Result<VTOPCredentialStatus>> {
  return runAction(
    { role: 'user', schema: z.undefined(), limit: null },
    undefined,
    async ({ id }) => {
      await deleteVTOPCredentials(id)
      await expireLegacyVTOPCookies()
      await logSecurityEvent(id, 'vtop_credentials_unlinked', {}, { headers: await headers() })
      return { ok: true, data: { linked: false } }
    }
  )
}
