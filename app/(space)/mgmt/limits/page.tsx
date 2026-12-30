import { Limits } from '@/components/mgmt/limits'
import { requireAdmin } from '@/lib/mgmt/admin'
import { readSettings } from '@/lib/settings'

export default async function LimitsPage() {
  await requireAdmin()
  return <Limits limits={(await readSettings({ fresh: true })).limits} />
}
