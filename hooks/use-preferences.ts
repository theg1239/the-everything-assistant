'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSession } from 'next-auth/react'
import { toast } from 'sonner'
import { savePreferences } from '@/app/actions/preferences'
import { readJson } from '@/lib/http'
import { userPreferencesResponseSchema, type UserPreferences } from '@/types/preferences'

export function usePreferences(enabled = true) {
  const { data } = useSession()
  const id = data?.user?.id
  return useQuery({
    queryKey: ['preferences', id],
    enabled: enabled && !!id,
    staleTime: 300000,
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/user/preferences', { signal })
      if (!response.ok) throw new Error('Failed to load preferences')
      return (await readJson(response, userPreferencesResponseSchema)).preferences
    },
  })
}

export function usePreferenceEditor() {
  const { data } = useSession()
  const id = data?.user?.id
  const client = useQueryClient()
  const query = usePreferences()
  const write = useMutation({
    mutationKey: ['preferences', id],
    scope: { id: 'preferences-' + id },
    mutationFn: async (patch: UserPreferences) => {
      const result = await savePreferences(patch)
      if (!result.ok) throw new Error('Failed to save preferences')
      return result.data
    },
    onSuccess: async preferences => {
      const queryKey = ['preferences', id]
      await client.cancelQueries({ queryKey })
      client.setQueryData(queryKey, preferences)
      toast.success('Preferences saved successfully')
    },
    onError: () => toast.error('Failed to save preferences'),
  })
  return {
    preferences: query.data,
    save: write.mutate,
    disabled: !query.data || write.isPending,
    error: query.error,
  }
}
