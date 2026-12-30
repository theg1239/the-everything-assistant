import { memoryPagination } from '@/lib/pagination'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { memoryService } from '@/lib/memory/memory-service'

export async function GET(request: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return new NextResponse('Unauthorized', { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const params = memoryPagination.safeParse(Object.fromEntries(searchParams))
    if (!params.success) return new NextResponse('Invalid pagination', { status: 400 })
    const result = await memoryService.getUserMemories(session.user.id, params.data)
    return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('Failed to fetch memories:', error)
    return new NextResponse('Internal server error', { status: 500 })
  }
}
