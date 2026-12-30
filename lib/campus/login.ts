import { prisma } from '@/lib/prisma'
import { claimMs } from './store'
import { getVTOPCredentialsForUser, type VTOPCredentials } from '@/lib/vtop-credential-store'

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
  // One atomic acquisition even when both tabs see a student with no previous sync.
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
    return await work({ userId, claimedAt, errors: claim.errors, credentials })
  } finally {
    await prisma.campusSync.updateMany({ where: { userId, claimedAt }, data: { claimedAt: null } })
  }
}

/** One visit at a time per student. Whatever asks second waits for the first to finish. */
export async function whenFree<T>(work: () => Promise<T | 'busy'>, signal?: AbortSignal) {
  const until = Date.now() + 75_000
  for (;;) {
    const result = await work()
    if (result !== 'busy' || Date.now() > until || signal?.aborted) return result
    await new Promise(resolve => setTimeout(resolve, 1500))
  }
}

export async function pauseLogin({ userId, claimedAt, errors }: Login, reason: string | undefined) {
  await prisma.campusSync.updateMany({
    where: { userId, claimedAt },
    data: { pausedAt: new Date(), errors: { ...errors, login: reason ?? 'login_failed' } },
  })
}
