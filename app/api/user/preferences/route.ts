import { actorFor } from '@/lib/action'
import { getPreferences } from '@/lib/preferences'

export async function GET() {
  const actor = await actorFor('user')
  if (!actor.ok) return new Response('Unauthorized', { status: 401 })
  const preferences = await getPreferences(actor.data.id)
  if (!preferences) return new Response('Not found', { status: 404 })
  return Response.json({ preferences }, { headers: { 'Cache-Control': 'private, no-store' } })
}
