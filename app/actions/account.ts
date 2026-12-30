'use server'

import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { uploadPrefixes } from '@/lib/upload-access'
import { deleteUploads } from '@/lib/upload-storage'
import { clearCurrentSessionVerification, hasFreshMfa } from '@/lib/session'
import { MFA_STEP_UP_REQUIRED, type DeleteAccountResult } from '@/types/api/mfa'

export async function deleteAccountAction(): Promise<DeleteAccountResult> {
  const session = await auth()
  if (!session?.user?.id) {
    throw new Error('unauthorized')
  }

  const userId = session.user.id
  const mfaEnabled = session.user.mfaRequired === true
  if (!(await hasFreshMfa({ userId, mfaEnabled }))) {
    return { ok: false, error: MFA_STEP_UP_REQUIRED }
  }

  await Promise.all(uploadPrefixes(userId).map(deleteUploads))
  await prisma.$transaction(async tx => {
    await tx.webAuthnCredential.deleteMany({ where: { userId } })
    await tx.tokenUsage.deleteMany({ where: { userId } })
    await tx.securityLog.deleteMany({ where: { userId } })
    await tx.whatsAppConversation.deleteMany({ where: { userId } })
    await tx.memory.deleteMany({ where: { userId } })
    await tx.memorySettings.deleteMany({ where: { userId } })
    await tx.chat.deleteMany({ where: { userId } })
    await tx.session.deleteMany({ where: { userId } })
    await tx.account.deleteMany({ where: { userId } })
    await tx.vTOPSnapshot.deleteMany({ where: { userId } })
    await tx.user.delete({ where: { id: userId } })
  })

  await clearCurrentSessionVerification()
  return { ok: true }
}
