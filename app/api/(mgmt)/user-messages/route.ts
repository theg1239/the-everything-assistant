import { NextRequest, NextResponse } from 'next/server'
import { adminDenial } from '@/lib/admin'
import { pagination } from '@/lib/pagination'
import { prisma } from '@/lib/prisma'
import type { Prisma } from '@/prisma/generated/client'

export async function GET(request: NextRequest) {
  try {
    const denied = await adminDenial()
    if (denied) return denied
    const params = new URL(request.url).searchParams
    const page = pagination(50).safeParse(Object.fromEntries(params))
    if (!page.success) return NextResponse.json({ error: 'Invalid pagination' }, { status: 400 })
    const { q, limit, offset } = page.data
    const userId = params.get('userId')
    if (!userId || userId.length > 128)
      return NextResponse.json({ error: 'Invalid userId' }, { status: 400 })
    const where: Prisma.MessageWhereInput = {
      chat: { userId },
      ...(q ? { content: { contains: q, mode: 'insensitive' } } : {}),
    }

    const messages = await prisma.message.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      select: { id: true, chatId: true, role: true, content: true, created_at: true },
    })

    const mapped = messages.map(m => ({
      id: m.id,
      chatId: m.chatId,
      role: m.role,
      content: m.content,
      createdAt: m.created_at,
    }))

    return NextResponse.json(
      { messages: mapped },
      { headers: { 'Cache-Control': 'private, no-store' } }
    )
  } catch (error) {
    console.error('Mgmt user-messages fetch failed:', error)
    return NextResponse.json(
      {
        error: 'Failed to fetch user messages',
      },
      { status: 500 }
    )
  }
}
