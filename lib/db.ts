import { webUrl } from './output-url'
import * as z from 'zod'
import { prisma } from './prisma'
import { sanitizeToolInvocations } from './sanitize-tools'
import { generateChatPath } from './utils'
import type { Attachment } from '@/types/attachment'
import { Prisma } from '@/prisma/generated/client'

export interface User {
  id: string
  email: string
  name: string | null
  image: string | null
  preferences?: Prisma.JsonValue
  created_at: Date
  updated_at: Date
}

/**
 * Tool invocations persisted in `messages.tool_invocations` (legacy AI SDK shape).
 * Entries without a tool name are dropped; unknown keys are kept.
 */
const storedToolInvocationSchema = z.looseObject({
  toolCallId: z.string().catch(''),
  toolName: z.string(),
  args: z.record(z.string(), z.unknown()).optional().catch(undefined),
  result: z.unknown().optional(),
  state: z.enum(['partial-call', 'call', 'result', 'error']).optional().catch(undefined),
  error: z.string().optional().catch(undefined),
})

export type StoredToolInvocation = z.infer<typeof storedToolInvocationSchema>

const attachmentSchema = z.object({
  url: z.string().refine(value => Boolean(webUrl(value))),
  name: z.string().nullish(),
  contentType: z.string(),
})

/** Sanitizes DB tool-invocation JSON (strips VTOP credentials) and keeps well-formed entries. */
function readToolInvocations(value: Prisma.JsonValue): StoredToolInvocation[] | undefined {
  if (!Array.isArray(value)) return undefined
  return sanitizeToolInvocations(value).flatMap(item => {
    const parsed = storedToolInvocationSchema.safeParse(item)
    return parsed.success ? [parsed.data] : []
  })
}

function readAttachments(value: Prisma.JsonValue): Attachment[] | undefined {
  if (!Array.isArray(value)) return undefined
  return value.flatMap(item => {
    const parsed = attachmentSchema.safeParse(item)
    return parsed.success ? [parsed.data] : []
  })
}

/** Sanitized, JSON-only copy of tool invocations for a DB write. */
function toToolInvocationsJson(toolInvocations: unknown): Prisma.InputJsonValue | undefined {
  if (!toolInvocations) return undefined
  try {
    return sanitizeToolInvocations(
      Array.isArray(toolInvocations) ? toolInvocations : [toolInvocations]
    )
  } catch (error) {
    console.error('Failed to serialize toolInvocations for DB:', error)
    return undefined
  }
}

const isMessageRole = (role: string): role is Message['role'] =>
  role === 'user' || role === 'assistant' || role === 'system'

/** DB roles are free-form strings; anything unexpected is treated as an assistant message. */
const toMessageRole = (role: string): Message['role'] => (isMessageRole(role) ? role : 'assistant')

export interface Chat {
  id: string
  userId: string
  title: string
  created_at: Date
  updated_at: Date
  path: string
}

export interface ChatShare {
  id: string
  chatId: string
  userId: string
  title?: string | null
  revoked: boolean
  createdAt: Date
}

export interface Message {
  id: string
  chatId: string
  role: 'user' | 'assistant' | 'system'
  content: string
  toolInvocations?: StoredToolInvocation[]
  attachments?: Attachment[]
  created_at: Date
  vote?: boolean
}

export interface Vote {
  chatId: string
  messageId: string
  is_upvoted: boolean
}

export async function getUser(email: string): Promise<User | null> {
  try {
    const user = await prisma.user.findUnique({
      where: { email },
    })
    return user ? { ...user, email: user.email ?? email } : null
  } catch (error) {
    console.error('Error getting user:', error)
    return null
  }
}

export async function createUser(email: string, name: string, image?: string): Promise<User> {
  const user = await prisma.user.create({
    data: {
      email,
      name,
      image,
    },
  })
  return { ...user, email: user.email ?? email }
}

export async function getChats(
  userId: string,
  limit = 15,
  offset = 0,
  archived = false
): Promise<Chat[]> {
  return prisma.chat.findMany({
    where: { userId, archived, path: { not: '' } },
    orderBy: [{ updated_at: 'desc' }, { id: 'desc' }],
    take: limit,
    skip: offset,
    select: { id: true, userId: true, title: true, created_at: true, updated_at: true, path: true },
  })
}

export async function getChat(id: string, userId: string): Promise<Chat | null> {
  try {
    const chat = await prisma.chat.findFirst({
      where: {
        id,
        userId,
        path: { not: '' },
      },
      select: {
        id: true,
        userId: true,
        title: true,
        created_at: true,
        updated_at: true,
        path: true,
      },
    })
    return chat
  } catch (error) {
    console.error('Error getting chat:', error)
    return null
  }
}

export async function createChatShare(chatId: string, userId: string) {
  return prisma.$transaction(async tx => {
    const chat = await tx.chat.findUnique({
      where: { id: chatId, userId, path: { not: '' } },
      select: {
        title: true,
        shares: {
          where: { userId, revoked: false },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { id: true, createdAt: true },
        },
        messages: { orderBy: { created_at: 'desc' }, take: 1, select: { created_at: true } },
      },
    })
    if (!chat) return null
    // A link shows the chat as it was when shared, so new messages need a new link.
    const [latest] = chat.shares
    const [lastMessage] = chat.messages
    if (latest && (!lastMessage || lastMessage.created_at <= latest.createdAt)) return latest
    return tx.chatShare.create({
      data: { chatId, userId, title: chat.title },
      select: { id: true },
    })
  })
}

export async function stopSharing(chatId: string, userId: string) {
  await prisma.chatShare.updateMany({
    where: { chatId, userId, revoked: false },
    data: { revoked: true },
  })
}

// An archived chat keeps its route. A deleted chat has no route while Undo holds the row.
export async function removeFromHistory(id: string, userId: string) {
  return prisma.$transaction(async tx => {
    const result = await tx.chat.updateMany({
      where: { id, userId, archived: false },
      data: { archived: true, path: '' },
    })
    if (!result.count) return false
    await tx.chatShare.updateMany({
      where: { chatId: id, userId, revoked: false },
      data: { revoked: true },
    })
    return true
  })
}

export async function finishDelete(id: string, userId: string) {
  await prisma.chat.deleteMany({ where: { id, userId, archived: true, path: '' } })
}

/** Closing the tab during Undo leaves the row behind, so an hour later it goes too. */
export async function purgeDeleted(now: Date) {
  await prisma.chat.deleteMany({
    where: { archived: true, path: '', updated_at: { lt: new Date(now.getTime() - 3_600_000) } },
  })
}

export async function getChatShareWithMessages(
  shareId: string
): Promise<{ share: ChatShare; chat: Chat; messages: Message[] } | null> {
  try {
    // One query: the messages come with the chat (`relationJoins`), instead of a second
    // round trip after the share lookup. Same order as `getMessages`.
    const row = await prisma.chatShare.findFirst({
      where: { id: shareId, revoked: false, chat: { path: { not: '' } } },
      include: {
        chat: {
          select: {
            id: true,
            userId: true,
            title: true,
            created_at: true,
            updated_at: true,
            path: true,
            messages: {
              orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
              select: messageSelect,
            },
          },
        },
      },
    })
    if (!row || !row.chat) return null
    const { chat: chatWithMessages, ...share } = row
    const { messages, ...chat } = chatWithMessages
    return {
      share,
      chat,
      messages: messages.filter(message => message.created_at <= share.createdAt).map(toMessage),
    }
  } catch (error) {
    console.error('Error loading shared chat:', error)
    return null
  }
}
export async function createChat(
  userId: string,
  title: string,
  path?: string,
  id?: string
): Promise<Chat> {
  const resolvedPath = path ?? (id ? `/chat/${id}` : generateChatPath())

  const chat = await prisma.chat.create({
    data: {
      ...(id ? { id } : {}),
      userId,
      title,
      path: resolvedPath,
    },
    select: {
      id: true,
      userId: true,
      title: true,
      created_at: true,
      updated_at: true,
      path: true,
    },
  })

  return { ...chat, path: resolvedPath }
}

export async function createChatWithFirstMessage(
  userId: string,
  title: string,
  path: string,
  messageContent: string,
  messageId?: string
): Promise<{ chat: Chat; message: Message }> {
  const result = await prisma.$transaction(
    async tx => {
      const chat = await tx.chat.create({
        data: {
          userId,
          title,
          path,
        },
        select: {
          id: true,
          userId: true,
          title: true,
          created_at: true,
          updated_at: true,
          path: true,
        },
      })

      const message = await tx.message.create({
        data: {
          id: messageId,
          chatId: chat.id,
          role: 'user',
          content: messageContent,
          tool_invocations: undefined,
        },
        select: {
          id: true,
          chatId: true,
          role: true,
          content: true,
          tool_invocations: true,
          created_at: true,
        },
      })

      return {
        chat,
        message: {
          ...message,
          role: toMessageRole(message.role),
          toolInvocations: readToolInvocations(message.tool_invocations),
        },
      }
    },
    {
      isolationLevel: 'ReadCommitted',
      maxWait: 5000,
      timeout: 10000,
    }
  )

  return result
}

export async function updateChat(id: string, title: string): Promise<void> {
  await prisma.chat.update({
    where: { id },
    data: {
      title,
      updated_at: new Date(),
    },
    select: { id: true },
  })
}

export async function deleteChat(id: string, userId: string) {
  const result = await prisma.chat.deleteMany({ where: { id, userId } })
  return result.count > 0
}

export async function deleteAllChats(userId: string, archived: boolean): Promise<number> {
  const result = await prisma.chat.deleteMany({ where: { userId, archived } })
  return result.count
}

export async function archiveAllChats(userId: string): Promise<number> {
  const result = await prisma.chat.updateMany({
    where: {
      userId,
      archived: false,
    },
    data: {
      archived: true,
    },
  })
  return result.count
}

export async function saveTokenUsage(params: {
  userId?: string | null
  chatId?: string | null
  model?: string | null
  stepIndex?: number | null
  inputTokens: number
  outputTokens: number
  totalTokens: number
  meta?: Prisma.InputJsonValue
}): Promise<void> {
  // Insert-only (several per chat turn): don't read the row back.
  await prisma.tokenUsage.create({
    select: { id: true },
    data: {
      userId: params.userId || null,
      chatId: params.chatId || null,
      model: params.model || null,
      stepIndex: params.stepIndex ?? null,
      inputTokens: params.inputTokens,
      outputTokens: params.outputTokens,
      totalTokens: params.totalTokens,
      meta: params.meta,
    },
  })
}

export async function getRecentTokenUsage() {
  const rows = await prisma.tokenUsage.findMany({
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 25,
    omit: { meta: true },
  })
  return rows.map(row => ({ ...row, createdAt: row.createdAt.toISOString() }))
}

export async function getTokenUsageSummary() {
  const to = new Date()
  const from = new Date(to.getTime() - 86400000)
  const { _sum, _count } = await prisma.tokenUsage.aggregate({
    where: { createdAt: { gte: from, lte: to } },
    _sum: { inputTokens: true, outputTokens: true, totalTokens: true },
    _count: { _all: true },
  })
  return {
    from: from.toISOString(),
    to: to.toISOString(),
    totalPromptTokens: _sum.inputTokens ?? 0,
    totalCompletionTokens: _sum.outputTokens ?? 0,
    totalTokens: _sum.totalTokens ?? 0,
    count: _count._all,
  }
}

export async function restoreChat(id: string, userId: string) {
  const result = await prisma.chat.updateMany({
    where: { id, userId, archived: true },
    data: { archived: false, path: `/chat/${id}` },
  })
  return result.count > 0
}

const messageSelect = {
  id: true,
  chatId: true,
  role: true,
  content: true,
  tool_invocations: true,
  attachments: true,
  created_at: true,
} as const

/** DB row -> `Message` (raw tool-invocation JSON is sanitized and not carried along). */
export const toMessage = ({
  tool_invocations,
  attachments,
  role,
  ...rest
}: Prisma.MessageGetPayload<{ select: typeof messageSelect }>): Message => ({
  ...rest,
  role: toMessageRole(role),
  toolInvocations: readToolInvocations(tool_invocations),
  attachments: readAttachments(attachments),
})

export type MessagesPage = {
  /** Oldest first. */
  messages: Message[]
  /** Whether the chat has messages older than `messages[0]`. */
  hasMore: boolean
}

/**
 * The newest `limit` messages of a chat — or, with `before` (a message id of this chat), the
 * newest `limit` messages older than that one — returned oldest first. Ordered by
 * `(created_at, id)` so pages never overlap or skip rows that share a timestamp; reads use the
 * `(chatId, created_at)` index. An unknown `before` id yields an empty page.
 */
export async function getMessagesPage(
  chatId: string,
  { limit, before }: { limit: number; before?: string }
): Promise<MessagesPage> {
  try {
    let olderThan: Prisma.MessageWhereInput = {}
    if (before) {
      const cursor = await prisma.message.findFirst({
        where: { id: before, chatId },
        select: { id: true, created_at: true },
      })
      if (!cursor) return { messages: [], hasMore: false }
      olderThan = {
        OR: [
          { created_at: { lt: cursor.created_at } },
          { created_at: cursor.created_at, id: { lt: cursor.id } },
        ],
      }
    }
    // One extra row tells whether anything older remains.
    const rows = await prisma.message.findMany({
      where: { chatId, ...olderThan },
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: { ...messageSelect, votes: { where: { chatId }, select: { is_upvoted: true } } },
    })
    const hasMore = rows.length > limit
    const page = hasMore ? rows.slice(0, limit) : rows
    return {
      messages: page.reverse().map(({ votes, ...row }) => ({
        ...toMessage(row),
        vote: votes[0]?.is_upvoted,
      })),
      hasMore,
    }
  } catch (error) {
    console.error('Error getting messages page:', error)
    return { messages: [], hasMore: false }
  }
}

export async function saveMessage(
  chatId: string,
  role: 'user' | 'assistant' | 'system',
  content: string,
  toolInvocations?: unknown,
  messageId?: string,
  attachments?: Attachment[]
): Promise<Pick<Message, 'id' | 'created_at'>> {
  const safeToolInvocations = toToolInvocationsJson(toolInvocations)
  // Callers already hold the content/tool invocations; don't ship them back from the DB.
  return prisma.message.create({
    data: {
      id: messageId,
      chatId,
      role,
      content,
      tool_invocations: safeToolInvocations,
      attachments: attachments?.filter(file => webUrl(file.url)),
    },
    select: { id: true, created_at: true },
  })
}

// Stable positions deduplicate concurrent imports. Explicit timestamps preserve the turn order.
export async function saveMessagesInOrder(
  chatId: string,
  messages: ReadonlyArray<{ role: 'user' | 'assistant'; content: string }>,
  offset: number
): Promise<void> {
  if (messages.length === 0) return
  const firstAt = Date.now() - (messages.length - 1)
  await prisma.message.createMany({
    skipDuplicates: true,
    data: messages.map((message, index) => ({
      id: `guest:${chatId}:${offset + index}`,
      chatId,
      role: message.role,
      content: message.content,
      created_at: new Date(firstAt + index),
    })),
  })
}

/** Replaces a saved message's tool invocations (used to attach post-processed tool output). */
export async function updateMessageToolInvocations(
  messageId: string,
  toolInvocations: unknown
): Promise<void> {
  await prisma.message.update({
    where: { id: messageId },
    data: { tool_invocations: toToolInvocationsJson(toolInvocations) },
    select: { id: true },
  })
}

/** The newest message of a chat (any role), or null. Single indexed row read. */
export async function getLatestMessage(chatId: string): Promise<Message | null> {
  const message = await prisma.message.findFirst({
    where: { chatId },
    orderBy: { created_at: 'desc' },
    select: messageSelect,
  })
  return message ? toMessage(message) : null
}

/**
 * Records a vote on an existing message of a chat the user owns. Never creates
 * messages; returns false (nothing written) when the message is not in that chat
 * or the chat is not the user's.
 */
export async function saveVote(params: {
  userId: string
  chatId: string
  messageId: string
  isUpvoted: boolean
}): Promise<boolean> {
  const { userId, chatId, messageId, isUpvoted } = params
  const message = await prisma.message.findFirst({
    where: { id: messageId, chatId, chat: { userId } },
    select: { id: true },
  })
  if (!message) return false

  await prisma.vote.upsert({
    where: {
      chatId_messageId: {
        chatId,
        messageId,
      },
    },
    update: {
      is_upvoted: isUpvoted,
    },
    create: {
      chatId,
      messageId,
      is_upvoted: isUpvoted,
    },
    select: { chatId: true },
  })
  return true
}

export async function getChatsWithMessageCounts(
  userId: string,
  limit: number = 15,
  offset: number = 0
): Promise<(Chat & { messageCount: number })[]> {
  const chatsWithCounts = await prisma.chat.findMany({
    where: {
      userId,
      archived: false,
    },
    orderBy: { updated_at: 'desc' },
    take: limit,
    skip: offset,
    select: {
      id: true,
      userId: true,
      title: true,
      created_at: true,
      updated_at: true,
      path: true,
      _count: {
        select: {
          messages: true,
        },
      },
    },
  })

  return chatsWithCounts.map(chat => ({
    id: chat.id,
    userId: chat.userId,
    title: chat.title,
    created_at: chat.created_at,
    updated_at: chat.updated_at,
    path: chat.path,
    messageCount: chat._count.messages,
  }))
}
