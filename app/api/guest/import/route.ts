import { auth } from '@/lib/auth'
import { createChat, getChat, saveMessagesInOrder } from '@/lib/db'
import { prisma } from '@/lib/prisma'
import { extractTitleFromContent, generateUUID } from '@/lib/utils'
import {
  guestImportPayloadSchema,
  computeMessagesToAppend,
  toImportedMessages,
} from '@/lib/guest-import'

export async function POST(req: Request) {
  const session = await auth()

  if (!session?.user?.id) {
    return new Response('Unauthorized', { status: 401 })
  }

  const raw = await req.json().catch(() => null)
  const parsedPayload = guestImportPayloadSchema.safeParse(raw)

  if (!parsedPayload.success) {
    return new Response('Invalid payload', { status: 400 })
  }
  const payload = parsedPayload.data

  const messages = toImportedMessages(payload.messages)

  if (messages.length === 0) {
    return new Response('No messages to import', { status: 400 })
  }

  const userId = session.user.id
  const id = payload.chatId ?? generateUUID()
  const title = extractTitleFromContent(messages.find(m => m.role === 'user')?.content ?? '')
  let chat = await getChat(id, userId)
  if (!chat) {
    try {
      chat = await createChat(userId, title, `/chat/${id}`, id)
    } catch (error) {
      // A second tab may have created the same chat during sign-in.
      chat = await getChat(id, userId)
      if (!chat) throw error
    }
  }

  const existing = await prisma.message.findMany({
    where: { chatId: chat.id },
    orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
    select: { role: true, content: true },
    take: messages.length,
  })
  const tail = computeMessagesToAppend(existing, messages)
  await saveMessagesInOrder(chat.id, tail, existing.length)
  return Response.json({ chatId: chat.id, path: chat.path })
}
