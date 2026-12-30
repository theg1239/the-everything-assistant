import { dayMs } from '@/lib/campus/time'
import { prisma } from '@/lib/prisma'
import { readSettings } from '@/lib/settings'
import { userRateLimiter } from '@/lib/user-rate-limiter'
import type { Prisma } from '@/prisma/generated/client'

const PAGE = 25
const iso = (date: Date) => date.toISOString()

async function usageOf(ids: string[]) {
  const where = { userId: { in: ids }, createdAt: { gte: new Date(Date.now() - 30 * dayMs) } }
  const [tokens, replies] = await Promise.all([
    prisma.tokenUsage.groupBy({
      by: ['userId'],
      where,
      _sum: { totalTokens: true },
      _max: { createdAt: true },
    }),
    prisma.tokenUsage.groupBy({
      by: ['userId'],
      where: { ...where, stepIndex: 0 },
      _count: { _all: true },
    }),
  ])
  const counted = new Map(replies.map(row => [row.userId, row._count._all]))
  return new Map(
    tokens.map(row => [
      row.userId,
      {
        tokens: row._sum.totalTokens ?? 0,
        replies: counted.get(row.userId) ?? 0,
        last: row._max.createdAt ? iso(row._max.createdAt) : null,
      },
    ])
  )
}

export async function findPeople(q: string, offset: number) {
  const { paused } = await readSettings({ fresh: true })
  const match = { contains: q, mode: 'insensitive' as const }
  const where: Prisma.UserWhereInput = q ? { OR: [{ email: match }, { name: match }] } : {}
  const rows = await prisma.user.findMany({
    where,
    skip: offset,
    take: PAGE + 1,
    orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
    select: { id: true, name: true, email: true, created_at: true },
  })
  const shown = rows.slice(0, PAGE)
  const usage = await usageOf(shown.map(({ id }) => id))
  return {
    people: shown.map(({ id, name, email, created_at }) => ({
      id,
      name,
      email,
      joined: iso(created_at),
      paused: paused.includes(id),
      replies: usage.get(id)?.replies ?? 0,
    })),
    more: rows.length > PAGE,
  }
}

export async function readPerson(id: string) {
  const [user, usage, limits, { paused }] = await Promise.all([
    prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        created_at: true,
        mfaEnabled: true,
        vtopCredential: { select: { updatedAt: true } },
        campusSync: { select: { pausedAt: true } },
        _count: { select: { chats: true, sessions: true } },
      },
    }),
    usageOf([id]),
    userRateLimiter()
      .then(async limiter => ({
        config: limiter.getConfig(),
        left: await limiter.getUserUsageStats(id),
      }))
      .catch(() => null),
    readSettings({ fresh: true }),
  ])
  if (!user) return null
  const { tokens = 0, replies = 0, last = null } = usage.get(id) ?? {}
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    joined: iso(user.created_at),
    twoStep: user.mfaEnabled,
    vtop: !user.vtopCredential ? 'none' : user.campusSync?.pausedAt ? 'stopped' : 'linked',
    chats: user._count.chats,
    devices: user._count.sessions,
    paused: paused.includes(id),
    tokens,
    replies,
    last,
    left: limits && {
      hour: limits.left.hour.remaining,
      day: limits.left.day.remaining,
      perHour: limits.config.requestsPerHour,
      perDay: limits.config.requestsPerDay,
    },
  }
}

export type PersonRow = Awaited<ReturnType<typeof findPeople>>['people'][number]
export type PersonDetail = NonNullable<Awaited<ReturnType<typeof readPerson>>>

export async function chatsOf(userId: string, offset: number) {
  const rows = await prisma.chat.findMany({
    where: { userId },
    skip: offset,
    take: PAGE + 1,
    orderBy: [{ updated_at: 'desc' }, { id: 'desc' }],
    select: { id: true, title: true, updated_at: true },
  })
  return {
    chats: rows
      .slice(0, PAGE)
      .map(({ id, title, updated_at }) => ({ id, title, at: iso(updated_at) })),
    more: rows.length > PAGE,
  }
}

export async function messagesOf(chatId: string, offset: number) {
  const rows = await prisma.message.findMany({
    where: { chatId, role: { in: ['user', 'assistant'] } },
    skip: offset,
    take: PAGE + 1,
    orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
    select: { id: true, role: true, content: true },
  })
  return { messages: rows.slice(0, PAGE), more: rows.length > PAGE }
}
