import { useQuery } from '@tanstack/react-query'
import { runHubToolAction } from '@/app/actions/hub'
import { asRecord } from '@/components/narrow'

/** One lookup and its answer. The same question again in the next ten minutes is instant. */
export function useLookup(tool: string, args: Record<string, string> | undefined) {
  return useQuery({
    queryKey: ['lookup', tool, args],
    enabled: !!args,
    staleTime: 600_000,
    retry: false,
    queryFn: async () => {
      const result = await runHubToolAction(tool, args)
      if (result.ok) return asRecord(result.data)
      throw new Error(
        result.code === 'limited' ? 'try again in a minute' : 'could not load results'
      )
    },
  })
}
