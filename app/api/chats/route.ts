import { getChats } from '@/lib/db'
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
    const { limit, offset } = page.data
    const chats = await getChats(session.user.id, limit, offset, searchParams.get('archived') === 'true')

    return Response.json(
      chats.map(chat => ({
        id: chat.id,
        title: chat.title,
        path: chat.path,
        createdAt: chat.created_at,
        updatedAt: chat.updated_at,
      })),
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    console.error('Error fetching chats:', error)
    return new Response('Internal Server Error', { status: 500 })
  }
}
