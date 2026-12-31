import { Tips } from '@/components/mgmt/tips'
import { requireAdmin } from '@/lib/mgmt/admin'
import { prisma } from '@/lib/prisma'

export default async function TipsPage() {
  await requireAdmin()
  const tips = await prisma.studentTip.findMany({
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: { id: true, claim: true, correction: true, createdAt: true },
  })
  return <Tips first={tips.map(tip => ({ ...tip, createdAt: tip.createdAt.toISOString() }))} />
}
