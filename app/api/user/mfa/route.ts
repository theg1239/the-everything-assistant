import { emailBinding } from '@/lib/runtime'
import { NextResponse } from 'next/server'
import { authAllowingPendingMfa } from '@/lib/auth'
import { canEncryptTotpSecret } from '@/lib/mfa-secret'
import { prisma } from '@/lib/prisma'

/** MFA status. Also used by the MFA challenge, so it accepts sessions pending MFA. */
export async function GET() {
  try {
    const session = await authAllowingPendingMfa()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        mfaEnabled: true,
        mfaMethod: true,
        backupCodes: true,
      },
    })

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    return NextResponse.json({
      mfaEnabled: user.mfaEnabled,
      mfaMethod: user.mfaMethod,
      hasBackupCodes: user.backupCodes.length > 0,
      backupCodesCount: user.backupCodes.length,
      ...(!session.mfa.required || session.mfa.verified
        ? {
            availability: {
              email: Boolean(emailBinding()),
              authenticator: await canEncryptTotpSecret(),
              security_key: true,
            },
          }
        : {}),
    })
  } catch (error) {
    console.error('MFA status check error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
