import { notFound } from 'next/navigation'
import { actorFor } from '@/lib/action'

export async function requireAdmin() {
  const actor = await actorFor('admin')
  if (!actor.ok) notFound()
  return actor.data
}
