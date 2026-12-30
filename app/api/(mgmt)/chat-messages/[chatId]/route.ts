import { NextRequest, NextResponse } from 'next/server'
import { adminDenial } from '@/lib/admin'
import { pagination } from '@/lib/pagination'
import { prisma } from '@/lib/prisma'

export const runtime = 'nodejs'

type ChatParams = Promise<{ chatId: string }>

export async function GET(req: NextRequest, { params }: { params: ChatParams }) {
  try {
    const { chatId } = await params

    const denied = await adminDenial()
    if (denied) return denied
    const page = pagination(100).safeParse(Object.fromEntries(req.nextUrl.searchParams))
    if (!page.success || !chatId || chatId.length > 128) {
      return NextResponse.json({ error: 'Invalid transcript request' }, { status: 400 })
    }
    const { limit, offset } = page.data
    const chat = await prisma.chat.findUnique({
      where: { id: chatId },
      select: {
        user: { select: { id: true, name: true, email: true } },
        messages: {
          where: { role: { in: ['user', 'assistant'] } },
          orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
          take: limit + 1,
          skip: offset,
          select: { id: true, role: true, content: true, created_at: true },
        },
      },
    })
    if (!chat) return NextResponse.json({ error: 'Chat not found' }, { status: 404 })
    const messages = chat.messages
      .slice(0, limit)
      .map(({ created_at, ...message }) => ({ ...message, createdAt: created_at }))
    return NextResponse.json(
      { chatId, user: chat.user, messages, hasMore: chat.messages.length > limit },
      { headers: { 'Cache-Control': 'private, no-store' } }
    )
  } catch (error) {
    console.error('Mgmt messages fetch failed:', error)
    return NextResponse.json(
      {
        error: 'Failed to fetch messages',
      },
      { status: 500 }
    )
  }
}
