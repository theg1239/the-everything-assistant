'use server'

import { actorFor } from '@/lib/action'
import { isRecord } from '@/lib/json'
import { prisma } from '@/lib/prisma'

export async function savedLoginStatus() {
  const actor = await actorFor('user')
  if (!actor.ok) return null
  const sync = await prisma.campusSync.findUnique({
    where: { userId: actor.data.id },
    select: { pausedAt: true, errors: true, updatedAt: true },
  })
  if (sync?.pausedAt)
    return isRecord(sync.errors) && sync.errors.login === 'account_locked'
      ? 'account locked. unlock it on vtop first.'
      : 'login rejected. update your login.'
  if (sync && isRecord(sync.errors) && sync.errors.login === 'captcha_failed')
    return 'the sign-in check failed. try again later.'
  return sync?.updatedAt.getTime() ? 'login saved' : 'login saved. vtop checks it the first time it’s used.'
}
