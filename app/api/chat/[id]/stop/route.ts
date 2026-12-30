import { auth } from '@/lib/auth'
import { stopTurn } from '../../lib/turn'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user?.id) return Response.json({ error: 'SESSION_EXPIRED' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(() => null)
  if (typeof body?.messageId !== 'string')
    return Response.json({ error: 'INVALID_REQUEST' }, { status: 400 })
  const accepted = await stopTurn(session.user.id, id, body.messageId)
  return Response.json({ accepted })
}
