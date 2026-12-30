import { Suspense } from 'react'
import { Overview } from '@/components/mgmt/overview'
import { Health } from '@/components/mgmt/health'
import { Bones } from '@/components/ui/pending'
import { requireAdmin } from '@/lib/mgmt/admin'
import { readOverview } from '@/lib/mgmt/overview'
import { readSettings } from '@/lib/settings'

export default async function MgmtPage() {
  await requireAdmin()
  const [data, { paused }] = await Promise.all([readOverview(), readSettings({ fresh: true })])
  return (
    <Overview data={data} paused={paused.length}>
      <Suspense fallback={<Bones of="health" widths={[82, 74, 88, 70, 80]} className="py-4" />}>
        <Health />
      </Suspense>
    </Overview>
  )
}
