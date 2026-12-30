import { userRateLimiter } from '@/lib/user-rate-limiter'
import { validateEnvironmentConfig, getEnvironmentSummary } from '@/lib/env-config'
import type { RateLimitStatusResponse } from '@/types/api/rate-limit'
import { getRecentTokenUsage, getTokenUsageSummary } from './db'
import {
  getDetailedUsageStats,
  getMessagesInLast30Minutes,
  getTotalUsers,
  getUsageHistory,
} from './stats'

async function getRateLimitStatus(): Promise<RateLimitStatusResponse> {
  const userConfig = (await userRateLimiter()).getConfig()
  const summary = getEnvironmentSummary()
  // getEnvironmentSummary() widens its labels to `string`; re-derive the literal unions here.
  const openaiApiKey = summary.openaiApiKey === 'Set' ? 'Set' : 'Not set'
  const adminEmail = summary.admin.email === 'Configured' ? 'Configured' : 'Not configured'

  return {
    status: 'ok',
    timestamp: new Date().toISOString(),
    environment: {
      validation: validateEnvironmentConfig(),
      summary: {
        hasAccessStore: summary.hasAccessStore,
        openaiApiKey,
        admin: { email: adminEmail },
      },
    },
    userRateLimit: {
      enabled: userConfig.enabled,
      requestsPerMinute: userConfig.requestsPerMinute,
      requestsPerHour: userConfig.requestsPerHour,
      requestsPerDay: userConfig.requestsPerDay,
    },
    healthCheck: {
      accessStore: summary.hasAccessStore ? 'Configured' : 'Not configured',
      openaiApiKey,
    },
  }
}

export async function readDashboard({ history, details }: { history: boolean; details: boolean }) {
  const [totalUsers, messagesInLast30Minutes, recent, summary, series, charts] = await Promise.all([
    getTotalUsers(),
    getMessagesInLast30Minutes(),
    getRecentTokenUsage(),
    getTokenUsageSummary(),
    history ? getUsageHistory() : undefined,
    details ? getDetailedUsageStats() : undefined,
  ])
  return {
    totalUsers,
    messagesInLast30Minutes,
    recent,
    summary,
    history: series,
    details: charts,
    status: await getRateLimitStatus(),
  }
}
