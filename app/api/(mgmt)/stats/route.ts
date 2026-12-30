import { adminDenial } from '@/lib/admin'
import { readDashboard } from '@/lib/dashboard'

export async function GET(request: Request) {
  const denied = await adminDenial()
  if (denied) return denied
  const params = new URL(request.url).searchParams
  const data = await readDashboard({
    history: params.get('history') === '1',
    details: params.get('details') === '1',
  })
  return Response.json(data, { headers: { 'Cache-Control': 'private, no-store' } })
}
