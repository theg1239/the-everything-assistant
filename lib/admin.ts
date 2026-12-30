import { NextResponse } from 'next/server'
import { actorFor } from '@/lib/action'

export async function adminDenial() {
  const actor = await actorFor('admin')
  if (actor.ok) return null
  return actor.code === 'unavailable'
    ? NextResponse.json({ error: 'Admin access not configured' }, { status: 503 })
    : NextResponse.json({ error: 'Forbidden' }, { status: 403 })
}
