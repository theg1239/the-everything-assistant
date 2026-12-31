import { listChats } from '@/lib/chat-summaries'
import { pagination } from '@/lib/pagination'
import { auth } from '@/lib/auth'

export async function GET(request: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return new Response('Unauthorized', { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const page = pagination(15).safeParse(Object.fromEntries(searchParams))
    if (!page.success) return new Response('Invalid pagination', { status: 400 })
    const { limit, offset, q } = page.data
    const chats = await listChats(session.user.id, {
      limit,
      offset,
      archived: searchParams.get('archived') === 'true',
      words: q,
    })

    return Response.json(chats, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Error fetching chats:', error)
    return new Response('Internal Server Error', { status: 500 })
  }
}
