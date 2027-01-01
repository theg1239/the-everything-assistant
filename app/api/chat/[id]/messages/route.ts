import { auth } from '@/lib/auth'
import { getChat, getMessagesPage } from '@/lib/db'
import { withCurrentCards } from '@/lib/vtop-task'
import { CHAT_HISTORY_PAGE_SIZE, toStoredMessage } from '@/lib/chat-history'

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const [session, { id }] = await Promise.all([auth(), params])
    if (!session?.user?.id) {
      return Response.json({ error: 'SESSION_EXPIRED' }, { status: 401 })
    }

    const searchParams = new URL(request.url).searchParams
    const before = searchParams.get('before') || undefined
    const requestedLimit = Number(searchParams.get('limit') ?? CHAT_HISTORY_PAGE_SIZE)
    const limit = Number.isInteger(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), CHAT_HISTORY_PAGE_SIZE)
      : CHAT_HISTORY_PAGE_SIZE

    const [chat, page] = await Promise.all([
      getChat(id, session.user.id),
      getMessagesPage(id, { limit, before }),
    ])
    if (!chat) {
      return new Response('Chat not found', { status: 404 })
    }

    return Response.json(
      {
        title: chat.title,
        messages: (await withCurrentCards(session.user.id, page.messages)).map(toStoredMessage),
        hasMore: page.hasMore,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    console.error('Error fetching chat messages:', error)
    return new Response('Internal Server Error', { status: 500 })
  }
}
