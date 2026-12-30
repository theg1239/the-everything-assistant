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
