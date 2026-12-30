import { Switches } from '@/components/mgmt/switches'
import { indiaDay } from '@/lib/campus/time'
import { requireAdmin } from '@/lib/mgmt/admin'
import { readSettings } from '@/lib/settings'

export default async function SwitchesPage() {
  await requireAdmin()
  const { features, planner, notice } = await readSettings({ fresh: true })
  return (
    <Switches features={features} planner={planner} notice={notice} today={indiaDay(new Date())} />
  )
}
