import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSession } from 'next-auth/react'
import { toast } from 'sonner'
import { saveMemorySettings } from '@/app/actions/memory'
import { readJson } from '@/lib/http'
import { memorySettingsResponseSchema } from '@/types/api/memory'

export function useMemorySettings() {
  const { data } = useSession()
  const client = useQueryClient()
  const queryKey = ['memorySettings', data?.user?.id]
  const settings = useQuery({
    queryKey,
    enabled: !!data?.user?.id,
    staleTime: 300000,
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/memories/settings', { signal })
      if (!response.ok) throw new Error('Failed to load memory settings')
      return readJson(response, memorySettingsResponseSchema)
    },
  })
  const write = useMutation({
    mutationFn: async (isEnabled: boolean) => {
      const result = await saveMemorySettings({ isEnabled })
      if (!result.ok) throw new Error('Failed to update memory settings')
      return result.data
    },
    onSuccess: async data => {
      await client.cancelQueries({ queryKey })
      client.setQueryData(queryKey, data)
    },
    onError: () => toast.error('Failed to update memory settings'),
  })
  return {
    enabled: settings.data?.isEnabled ?? true,
    toggle: write.mutate,
    disabled: !settings.data || write.isPending,
    error: settings.error,
  }
}
