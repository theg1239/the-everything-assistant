import { auth } from '@/lib/auth'
import { createChat, getChat, saveMessagesInOrder } from '@/lib/db'
import { prisma } from '@/lib/prisma'
import { extractTitleFromContent, generateUUID } from '@/lib/utils'
import {
  guestImportPayloadSchema,
  runIdempotentGuestImport,
  toImportedMessages,
  type ImportedMessage,
} from '@/lib/guest-import'

async function getExistingMessages(chatId: string): Promise<ImportedMessage[]> {
  const rows = await prisma.message.findMany({
    where: { chatId },
    orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
    select: { role: true, content: true },
  })
  return rows.flatMap(row =>
    row.role === 'user' || row.role === 'assistant'
      ? [{ role: row.role, content: row.content }]
      : []
  )
}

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

  const result = await runIdempotentGuestImport(
    {
      getChat,
      getExistingMessages,
      createChat,
      saveMessagesInOrder,
      generateId: generateUUID,
      extractTitle: extractTitleFromContent,
    },
    {
      userId: session.user.id,
      preferredChatId: payload.chatId,
      messages,
    }
  )

  return new Response(JSON.stringify(result), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}
