import * as z from 'zod'
import { rateLimitStatusResponseSchema } from './rate-limit'

/** Response schemas for the admin-only `app/api/(mgmt)/**` routes, as they arrive over JSON. */

/** Recent usage rows never include provider metadata. */
export const usageLogSchema = z.object({
  id: z.string(),
  userId: z.string().nullable(),
  chatId: z.string().nullable(),
  model: z.string().nullable(),
  stepIndex: z.number().nullable(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  totalTokens: z.number(),
  createdAt: z.string(),
})

const tokenTotalsSchema = z.object({
  totalPromptTokens: z.number(),
  totalCompletionTokens: z.number(),
  totalTokens: z.number(),
  count: z.number(),
})

/** `getTokenUsageSummary()` */
export const tokenUsageSummarySchema = tokenTotalsSchema.extend({
  from: z.string(),
  to: z.string(),
})

export const tokenUsageAllTimeSummarySchema = tokenTotalsSchema

export const lifetimeBucketSchema = z.object({
  ts: z.number(),
  totalTokens: z.number(),
})

/** `getDetailedUsageStats()` */
export const detailedUsageStatsSchema = z.object({
  hourlyHeatmap: z.array(z.object({ ts: z.number(), totalTokens: z.number() })),
  dailyPeaks: z.object({
    perDay: z.array(z.object({ day: z.string(), peakHour: z.number(), peakTokens: z.number() })),
    aggregatedPeakHour: z.number(),
  }),
  topModels: z.array(z.object({ model: z.string(), totalTokens: z.number(), count: z.number() })),
  tokensPerUser: z.array(
    z.object({ userId: z.string().nullable(), totalTokens: z.number(), count: z.number() })
  ),
  toolCallStats: z.array(z.object({ toolName: z.string(), count: z.number() })),
})

export const historySchema = z.object({
  lifetimeBuckets: z.array(lifetimeBucketSchema),
  summaryAllTime: tokenUsageAllTimeSummarySchema,
  movingAverages: z.array(z.object({ day: z.string(), avg: z.number() })),
})

export const dashboardSchema = z.object({
  totalUsers: z.number(),
  messagesInLast30Minutes: z.number(),
  recent: z.array(usageLogSchema),
  summary: tokenUsageSummarySchema,
  history: historySchema.optional(),
  details: detailedUsageStatsSchema.optional(),
  status: rateLimitStatusResponseSchema,
})

/** `GET /api/chat-messages/[chatId]` (filtered to user/assistant turns server-side). */
export const chatViewerDataSchema = z.object({
  chatId: z.string(),
  hasMore: z.boolean(),
  user: z
    .object({ id: z.string(), name: z.string().nullable(), email: z.string().nullable() })
    .nullable(),
  messages: z.array(
    z.object({
      id: z.string(),
      role: z.enum(['user', 'assistant']),
      content: z.string(),
      createdAt: z.string(),
    })
  ),
})

/** `GET /api/users` */
export const mgmtUsersResponseSchema = z.object({
  users: z.array(
    z.object({
      id: z.string(),
      name: z.string().nullable(),
      email: z.string().nullable(),
      createdAt: z.string(),
    })
  ),
})

/** `GET /api/user-messages` (all roles, unfiltered). */
export const mgmtUserMessagesResponseSchema = z.object({
  messages: z.array(
    z.object({
      id: z.string(),
      chatId: z.string(),
      role: z.string(),
      content: z.string(),
      createdAt: z.string(),
    })
  ),
})

/** `POST /api/hub/send-briefing` (success body). */
export const sendBriefingResponseSchema = z.object({
  ok: z.literal(true),
  user: z.object({ id: z.string(), email: z.string(), name: z.string().nullable() }),
  briefing: z.object({
    greeting: z.string(),
    messages: z.number(),
    actions: z.number(),
    scheduledAt: z.string().nullable(),
    referenceTime: z.string(),
  }),
})
