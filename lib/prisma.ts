import { PrismaClient } from '@/prisma/generated/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { databaseUrl } from '@/lib/runtime'
import { requestResource } from './request-resource'

const createClient = () =>
  new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl('app') }) })

const getClient = requestResource(createClient, client => client.$disconnect())

function nodeClient() {
  const node = globalThis as typeof globalThis & { __prismaClient?: PrismaClient }
  return (node.__prismaClient ??= createClient())
}

// NextAuth keeps this reference for the lifetime of the isolate. Resolve delegates at call time.
export const prisma: PrismaClient =
  typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers'
    ? new Proxy(Object.create(null), {
        get(_target, key) {
          const client = getClient()
          const value = Reflect.get(client, key)
          return typeof value === 'function' ? value.bind(client) : value
        },
      })
    : nodeClient()

export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`
    return true
  } catch (error) {
    console.error('Database connection failed:', error)
    return false
  }
}

export function withQueryTimer<T>(operation: string, queryFn: () => Promise<T>): Promise<T> {
  const start = Date.now()

  return queryFn().finally(() => {
    const duration = Date.now() - start
    if (duration > 1000) {
      console.warn(`Slow query detected: ${operation} took ${duration}ms`)
    }
  })
}
