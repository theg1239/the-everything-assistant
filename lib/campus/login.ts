import { prisma } from '@/lib/prisma'
import { AUTH_REJECTED_ERROR_KINDS } from '@/lib/vtop-errors'
import { claimMs } from './store'
import { getVTOPCredentialsForUser, type VTOPCredentials } from '@/lib/vtop-credential-store'
import { inSession } from '@/lib/vtop-session-id'

export type Login = {
  userId: string
  claimedAt: Date
  errors: Record<string, string>
  credentials: VTOPCredentials
}

export async function withCampusLogin<T>(
  userId: string,
  work: (login: Login) => Promise<T>
): Promise<T | 'link' | 'busy'> {
  const claimedAt = new Date()
  const [claim] = await prisma.$queryRaw<{ errors: Record<string, string> }[]>`
    INSERT INTO campus_syncs ("userId","claimedAt","updatedAt")
    SELECT ${userId}, ${claimedAt}, ${claimedAt}
    WHERE EXISTS (SELECT 1 FROM vtop_credentials WHERE "userId" = ${userId})
    ON CONFLICT ("userId") DO UPDATE SET "claimedAt"=excluded."claimedAt", "updatedAt"=excluded."updatedAt"
    WHERE campus_syncs."pausedAt" IS NULL AND
      (campus_syncs."claimedAt" IS NULL OR campus_syncs."claimedAt" < ${new Date(+claimedAt - claimMs)})
    RETURNING errors`
  if (!claim) {
    const status = await prisma.campusSync.findUnique({ where: { userId } })
    return status?.claimedAt && !status.pausedAt ? 'busy' : 'link'
  }
  try {
    const credentials = await getVTOPCredentialsForUser(userId)
    if (!credentials) return 'link'
    return await inSession(() => work({ userId, claimedAt, errors: claim.errors, credentials }))
  } finally {
    await prisma.campusSync.updateMany({ where: { userId, claimedAt }, data: { claimedAt: null } })
  }
}

export async function whenFree<T>(work: () => Promise<T | 'busy'>, signal?: AbortSignal) {
  const until = Date.now() + 75_000
  for (;;) {
    const result = await work()
    if (result !== 'busy' || Date.now() > until || signal?.aborted) return result
    await new Promise(resolve => setTimeout(resolve, 1500))
  }
}

export async function pauseLogin({ userId, claimedAt, errors }: Login, reason: string | undefined) {
  if (!reason || !AUTH_REJECTED_ERROR_KINDS.has(reason)) return
  await prisma.campusSync.updateMany({
    where: { userId, claimedAt },
    data: { pausedAt: new Date(), errors: { ...errors, login: reason } },
  })
}
