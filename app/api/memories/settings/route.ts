import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { memoryService } from '@/lib/memory/memory-service'

export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return new NextResponse('Unauthorized', { status: 401 })
    }

    const settings = await memoryService.getUserMemorySettings(session.user.id)
    return NextResponse.json(settings, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('Failed to fetch memory settings:', error)
    return new NextResponse('Internal server error', { status: 500 })
  }
}
