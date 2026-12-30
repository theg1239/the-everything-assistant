import { TURN_TIMEOUT_MS } from '@/lib/chat-errors'
import { generateId } from 'ai'
import type { LegacyMessage } from '@/lib/ai-message-conversion'
import { prisma } from '@/lib/prisma'
import { sanitizeToolInvocations } from '@/lib/sanitize-tools'
import { extractTitleFromContent } from '@/lib/utils'
import { isRecord } from '@/lib/json'

export class TurnConflict extends Error {}

export const interrupted = 'reply interrupted. try again.'
export const stopped = 'stopped.'
export type TurnStatus = 'generating' | 'stopping' | 'stopped' | 'failed' | 'complete'

// The existing transcript reader preserves structured results alongside the text.
function marker(id: string, status: TurnStatus) {
  return [
    {
      toolCallId: id,
      toolName: 'chatTurn',
      state: 'result',
      result: {
        status,
        retryable: true,
        ...(status === 'failed' ? { error: 'GENERATION_FAILED' } : {}),
      },
    },
  ]
}

export async function beginTurn(
  userId: string,
  chatId: string,
  question: LegacyMessage | undefined,
  replaceFrom?: string
) {
  const id = generateId()
  return prisma.$transaction(async tx => {
    const existing = await tx.chat.findUnique({
      where: { id: chatId },
      select: { userId: true, title: true, path: true },
    })
    if (existing && existing.userId !== userId) throw new TurnConflict()
    if (!existing && (replaceFrom || !question)) throw new TurnConflict()
    const chat =
      existing ??
      (await tx.chat.create({
        data: {
          id: chatId,
          userId,
          path: `/chat/${chatId}`,
          title: extractTitleFromContent(question?.content ?? ''),
        },
      }))

    let regenerate = false
    if (replaceFrom) {
      const target = await tx.message.findFirst({
        where: { chatId, id: replaceFrom },
        select: { id: true, role: true, created_at: true },
      })
      if (!target || !question) throw new TurnConflict()
      await tx.message.deleteMany({
        where: {
          chatId,
          OR: [
            { created_at: { gt: target.created_at } },
            { created_at: target.created_at, id: { gte: target.id } },
          ],
        },
      })
      regenerate = target.role === 'assistant'
      if (!regenerate && target.role !== 'user') throw new TurnConflict()
    }

    const latest = await tx.message.findMany({
      where: { chatId },
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      take: 2,
      select: { id: true, role: true, created_at: true },
    })
    let timestamp = Math.max(Date.now(), (latest[0]?.created_at.getTime() ?? 0) + 1)
    if (question) {
      const previous = latest[0]?.role === 'assistant' ? latest[1] : latest[0]
      if (regenerate && latest[0]?.id !== question.id) throw new TurnConflict()
      if (previous?.id === question.id) {
        const sameQuestion = await tx.message.findFirst({
          where: { id: question.id, chatId, role: 'user', content: question.content },
          select: { id: true },
        })
        if (!sameQuestion) throw new TurnConflict()
        const reply = latest[0]
        if (reply?.role === 'assistant') {
          const expired = Date.now() - reply.created_at.getTime() >= TURN_TIMEOUT_MS
          const row = await tx.message.findUniqueOrThrow({
            where: { id: reply.id },
            select: { tool_invocations: true },
          })
          const state = Array.isArray(row.tool_invocations) && row.tool_invocations[0]
          if (!isRecord(state) || state.toolName !== 'chatTurn' || !isRecord(state.result))
            throw new TurnConflict()
          if (!expired && !['failed', 'stopped'].includes(String(state.result.status)))
            throw new TurnConflict()
          await tx.message.delete({ where: { id: reply.id } })
        }
      } else {
        await tx.message.create({
          data: {
            chatId,
            id: question.id,
            role: 'user',
            content: question.content,
            attachments: question.attachments?.map(file => ({ ...file })),
            created_at: new Date(timestamp++),
          },
        })
      }
    }
    // Even a Worker terminated before the first token leaves a retryable turn.
    await tx.message.create({
      data: {
        chatId,
        id,
        role: 'assistant',
        content: interrupted,
        created_at: new Date(timestamp),
        tool_invocations: marker(id, 'generating'),
      },
    })
    return { chatId, id, title: chat.title, path: chat.path, isNew: !existing }
  })
}

export async function stopTurn(userId: string, chatId: string, id: string) {
  const update = await prisma.message.updateMany({
    where: {
      id,
      chatId,
      chat: { userId },
      role: 'assistant',
      tool_invocations: { equals: marker(id, 'generating') },
    },
    data: { tool_invocations: marker(id, 'stopping') },
  })
  return update.count > 0
}

// A stop may reach a different isolate. Replaced turns also lose their claim on the row.
export function watchStop(id: string, controller: AbortController) {
  let done = false
  let timer: ReturnType<typeof setTimeout>
  const check = async () => {
    try {
      const active = await prisma.message.findFirst({
        where: { id, tool_invocations: { equals: marker(id, 'generating') } },
        select: { id: true },
      })
      if (!active) controller.abort()
    } catch (error) {
      console.error('Stop check failed', error)
    }
    if (!done && !controller.signal.aborted) timer = setTimeout(check, 750)
  }
  timer = setTimeout(check, 750)
  return () => {
    done = true
    clearTimeout(timer)
  }
}

export async function finishTurn(
  id: string,
  status: 'complete' | 'failed' | 'stopped',
  text: string,
  tools: unknown[]
) {
  const saved = sanitizeToolInvocations(tools)
  const write = (expected: TurnStatus, outcome: TurnStatus, results = saved) =>
    prisma.message.updateMany({
      where: { id, tool_invocations: { equals: marker(id, expected) } },
      data: {
        content: text.trim() ? text : outcome === 'stopped' ? stopped : interrupted,
        tool_invocations: outcome === 'complete' ? results : [...marker(id, outcome), ...results],
      },
    })
  const save = async (expected: TurnStatus, outcome: TurnStatus) => {
    try {
      return await write(expected, outcome)
    } catch (error) {
      console.error('Could not save reply with tool results', error)
      return write(expected, outcome, [])
    }
  }
  if ((await save('generating', status)).count) return status
  await save('stopping', 'stopped')
  return 'stopped'
}
