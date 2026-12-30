import { Announcements } from '@/components/mgmt/announcements'
import { listBroadcasts } from '@/lib/broadcast'
import { requireAdmin } from '@/lib/mgmt/admin'

export default async function AnnouncementsPage() {
  await requireAdmin()
  return <Announcements first={await listBroadcasts()} />
}
