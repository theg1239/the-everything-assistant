import { useQuery } from '@tanstack/react-query'
import { useSession } from 'next-auth/react'
import { readJson } from '@/lib/http'
import {
  memoriesResponseSchema,
  memorySettingsResponseSchema,
  type MemoryResponse,
  type MemorySettingsResponse,
} from '@/types/api/memory'

export type MemoryWithId = MemoryResponse

const memoryKeys = {
  all: ['memories'] as const,
  lists: () => [...memoryKeys.all, 'list'] as const,
  list: (filters: { page?: number; pageSize?: number } = {}) =>
    [...memoryKeys.lists(), filters] as const,
  detail: (id: string) => [...memoryKeys.all, 'detail', id] as const,
  settings: () => ['memorySettings'] as const,
}

const MEMORIES_STALE_TIME = 1000 * 60 * 5 // 5 minutes
const MEMORIES_GC_TIME = 1000 * 60 * 15 // 15 minutes

export function useMemories({
  page = 1,
  pageSize = 20,
  enabled = true,
}: {
  page?: number
  pageSize?: number
  enabled?: boolean
} = {}) {
  const { data: session } = useSession()
  const hasSession = !!session?.user

  return useQuery<MemoryWithId[], Error>({
    queryKey: memoryKeys.list({ page, pageSize }),
    queryFn: async () => {
      const params = new URLSearchParams({
        page: page.toString(),
        pageSize: pageSize.toString(),
      })

      const response = await fetch(`/api/memories?${params.toString()}`)
      if (!response.ok) {
        throw new Error('Failed to fetch memories')
      }
      return readJson(response, memoriesResponseSchema)
    },
    enabled: hasSession && enabled,
    staleTime: MEMORIES_STALE_TIME,
    gcTime: MEMORIES_GC_TIME,
    refetchOnWindowFocus: false,
    retry: 1,
    placeholderData: previousData => previousData,
  })
}

export type MemorySettings = MemorySettingsResponse

const MEMORY_SETTINGS_STALE_TIME = 1000 * 60 * 10 // 10 minutes
const MEMORY_SETTINGS_GC_TIME = 1000 * 60 * 30 // 30 minutes

export function useMemorySettings() {
  const { data: session } = useSession()
  const hasSession = !!session?.user

  return useQuery<MemorySettings, Error>({
    queryKey: memoryKeys.settings(),
    queryFn: async () => {
      const response = await fetch('/api/memories/settings')
      if (!response.ok) {
        throw new Error('Failed to fetch memory settings')
      }
      return readJson(response, memorySettingsResponseSchema)
    },
    enabled: hasSession,
    staleTime: MEMORY_SETTINGS_STALE_TIME,
    gcTime: MEMORY_SETTINGS_GC_TIME,
    refetchOnWindowFocus: false,
    retry: 1,
    placeholderData: previousData => previousData,
  })
}
