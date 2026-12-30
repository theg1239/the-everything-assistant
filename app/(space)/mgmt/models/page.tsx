import { Models } from '@/components/mgmt/models'
import { requireAdmin } from '@/lib/mgmt/admin'
import { modelRegistry } from '@/lib/model-registry'
import { readSettings } from '@/lib/settings'

export default async function ModelsPage() {
  await requireAdmin()
  return <Models models={(await readSettings({ fresh: true })).models} usual={modelRegistry} />
}
