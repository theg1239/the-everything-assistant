import { NextResponse } from 'next/server'
import { auth, authAllowingPendingMfa } from '@/lib/auth'
import { importLegacyVTOPCookiesForUser } from '@/lib/server-vtop-credentials'
import { VTOPCredentialsConfigError } from '@/lib/vtop-credential-crypto'
import {
  LEGACY_VTOP_COOKIES,
  type VTOPCredentialStatus,
} from '@/lib/vtop-credential-schema'
import { hasVTOPCredentials } from '@/lib/vtop-credential-store'

const NO_STORE = { 'Cache-Control': 'no-store' }

function json(body: VTOPCredentialStatus | { error: string }, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE })
}

/** Expires the pre-server-storage cookies on this response, if the request carried any. */
function withLegacyCookiesExpired(request: Request, response: NextResponse): NextResponse {
  const cookieHeader = request.headers.get('cookie') ?? ''
  for (const name of LEGACY_VTOP_COOKIES) {
    if (cookieHeader.includes(`${name}=`)) response.cookies.delete({ name, path: '/' })
  }
  return response
}

function serverError(operation: string, error: unknown) {
  if (error instanceof VTOPCredentialsConfigError) {
    console.error(`[api/user/vtop-credentials] ${operation}: ${error.message}`)
    return json({ error: 'VTOP credential storage is not configured on this server.' }, 503)
  }
  console.error(
    `[api/user/vtop-credentials] ${operation} failed:`,
    error instanceof Error ? error.name : 'unknown error'
  )
  return json({ error: 'Something went wrong. Please try again.' }, 500)
}

async function unauthorized(request: Request) {
  const response = json({ error: 'Unauthorized' }, 401)
  // Fully signed out (not merely mid-MFA): drop legacy cookies so the next account to sign in
  // on this browser (shared lab PCs) can never import them.
  if (await authAllowingPendingMfa()) return json({ error: 'Verify your identity first.' }, 403)
  withLegacyCookiesExpired(request, response)
  return response
}

export async function GET(request: Request) {
  const session = await auth()
  if (!session?.user?.id) return unauthorized(request)
  const userId = session.user.id
  try {
    let status = await hasVTOPCredentials(userId)
    if (!status.linked) {
      const imported = await importLegacyVTOPCookiesForUser(userId, request)
      if (imported.status === 'imported') status = { linked: true, username: imported.username }
    }
    return withLegacyCookiesExpired(request, json(status))
  } catch (error) {
    return serverError('GET', error)
  }
}
