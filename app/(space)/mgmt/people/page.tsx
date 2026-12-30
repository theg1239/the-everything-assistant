import { People } from '@/components/mgmt/people'
import { requireAdmin } from '@/lib/mgmt/admin'
import { findPeople } from '@/lib/mgmt/people'

export default async function PeoplePage() {
  const { id } = await requireAdmin()
  return <People first={await findPeople('', 0)} self={id} />
}
