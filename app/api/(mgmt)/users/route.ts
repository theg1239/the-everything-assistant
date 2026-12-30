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
    const page = pagination(25).safeParse(Object.fromEntries(params))
    if (!page.success) return NextResponse.json({ error: 'Invalid pagination' }, { status: 400 })
    const { q, limit, offset } = page.data
    const where: Prisma.UserWhereInput = q
      ? {
          OR: [
            { email: { contains: q, mode: 'insensitive' } },
            { name: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {}

    const users = await prisma.user.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      select: { id: true, name: true, email: true, created_at: true },
    })

    const mapped = users.map(u => ({
      id: u.id,
      name: u.name,
      email: u.email,
      createdAt: u.created_at,
    }))

    return NextResponse.json(
      { users: mapped },
      { headers: { 'Cache-Control': 'private, no-store' } }
    )
  } catch (error) {
    console.error('Mgmt users fetch failed:', error)
    return NextResponse.json(
      {
        error: 'Failed to fetch users',
      },
      { status: 500 }
    )
  }
}
