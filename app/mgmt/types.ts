import type * as z from 'zod'
import type { dashboardSchema, historySchema, detailedUsageStatsSchema } from '@/types/api/mgmt'

export type Dashboard = z.infer<typeof dashboardSchema>
export type History = z.infer<typeof historySchema>
export type Details = z.infer<typeof detailedUsageStatsSchema>
export type UsageResponse = Pick<Dashboard, 'recent' | 'summary'> &
  History & { detailedStats?: Details }
export type StatsResponse = Pick<Dashboard, 'totalUsers' | 'messagesInLast30Minutes'> & {
  toolCallStats: Details['toolCallStats']
  detailedStats?: Details
}

export type MgmtUser = {
  id: string
  email?: string | null
  name?: string | null
}

export type BroadcastSlideField = 'title' | 'text' | 'image'

export type MgmtTab = 'overview' | 'tokens' | 'broadcasts' | 'stats' | 'users'

export const errorMessage = (error: unknown, fallback: string): string =>
  error instanceof Error && error.message ? error.message : fallback
