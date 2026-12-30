import { Redis } from '@upstash/redis'
import { requestResource } from './request-resource'

export const getRedis = requestResource(() => {
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  if (!url || !token) return null
  // An unreachable cache must not stall a request. Retrying a lost INCR response can double-charge.
  return new Redis({ url, token, retry: { retries: 0 }, signal: () => AbortSignal.timeout(2500) })
})
