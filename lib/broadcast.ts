import { revalidateTag, unstable_cache } from 'next/cache'
import { prisma } from '@/lib/prisma'
import {
  broadcastSlidesSchema,
  type BroadcastSlide,
  type LatestBroadcastResponse,
} from '@/types/api/broadcast'

const select = { id: true, slides: true, createdAt: true } as const
const orderBy = [{ createdAt: 'desc' as const }, { id: 'desc' as const }]
const tag = 'broadcast'

function project(row: { id: string; slides: unknown; createdAt: Date }): LatestBroadcastResponse {
  return {
    id: row.id,
    slides: broadcastSlidesSchema.parse(row.slides),
    createdAt: row.createdAt.toISOString(),
  }
}

export const getLatestBroadcast = unstable_cache(
  async () => {
    const row = await prisma.broadcast.findFirst({ orderBy, select })
    return row && project(row)
  },
  ['latest-broadcast'],
  { tags: [tag], revalidate: 300 }
)

export async function listBroadcasts() {
  const rows = await prisma.broadcast.findMany({ orderBy, select, take: 50 })
  return rows.map(project)
}

export async function publishBroadcast(slides: BroadcastSlide[]) {
  const row = await prisma.broadcast.create({ data: { slides }, select })
  revalidateTag(tag, { expire: 0 })
  return project(row)
}

export async function editBroadcast(id: string, slides: BroadcastSlide[]) {
  const [row] = await prisma.broadcast.updateManyAndReturn({
    where: { id },
    data: { slides },
    select,
  })
  if (!row) return null
  revalidateTag(tag, { expire: 0 })
  return project(row)
}

export async function removeBroadcast(id: string) {
  const { count } = await prisma.broadcast.deleteMany({ where: { id } })
  if (count) revalidateTag(tag, { expire: 0 })
  return count > 0
}
