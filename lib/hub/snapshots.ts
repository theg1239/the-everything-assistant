import { listVTOPSnapshots } from '@/lib/vtop-snapshots'
import { toJsonValue } from '@/lib/json'
import type { PersonalHubSnapshot } from '@/types/hub'
import { vtopResultSchema } from './vtop-result'

const storedSnapshotSchema = vtopResultSchema.partial()

export async function readHubSnapshots(userId: string, commands?: string[]) {
  const rows = await listVTOPSnapshots(userId, commands)
  const snapshots: PersonalHubSnapshot[] = rows.map(row => {
    const parsed = storedSnapshotSchema.safeParse(row.data)
    const data = parsed.success ? parsed.data : null
    return {
      command: row.command,
      title: data?.title || row.command,
      summary: data?.summary || 'no summary available',
      formatted_content: data?.formatted_content,
      structured_data: toJsonValue(data?.structured_data),
      meta: data?.meta || null,
      fetchedAt: row.fetchedAt.toISOString(),
    }
  })
  const lastSyncedAt = rows.reduce<Date | null>(
    (latest, row) => (!latest || row.fetchedAt > latest ? row.fetchedAt : latest),
    null
  )
  return {
    lastSyncedAt: lastSyncedAt ? lastSyncedAt.toISOString() : null,
    snapshots,
  }
}
