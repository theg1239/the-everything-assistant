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
  const title = extractTitleFromContent(messages.find(m => m.role === 'user')?.content ?? '')
  const create = (id: string) => createChat(userId, title, `/chat/${id}`, id)
  const known = payload.chatId
  const chat =
    (known &&
      ((await getChat(known, userId)) ??
        (await create(known).catch(() => getChat(known, userId))))) ||
    (await create(generateUUID()))

  const existing = await prisma.message.findMany({
    where: { chatId: chat.id },
    orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
    select: { role: true, content: true },
    take: messages.length,
  })
  const tail = computeMessagesToAppend(existing, messages)
  await saveMessagesInOrder(chat.id, tail, existing.length)
  return Response.json({ chatId: chat.id, path: chat.path, title: chat.title })
}
