'use client'

import { useCallback, useState } from 'react'
import type { HubToolArgs, HubToolRunState } from './types'
import { useHubToolExecutor } from './hub-tools-context'
import { errorMessage } from '@/components/narrow'

export function useHubTool(toolName: string) {
  const execute = useHubToolExecutor()
  const [state, setState] = useState<HubToolRunState<unknown>>({
    loading: false,
    error: null,
    result: null,
  })

  const run = useCallback(
    async (args: HubToolArgs) => {
      setState({ loading: true, error: null, result: null })
      try {
        const result = await execute(toolName, args)
        setState({ loading: false, error: null, result })
      } catch (e) {
        setState({ loading: false, error: errorMessage(e) || 'Unknown error', result: null })
      }
    },
    [execute, toolName]
  )

  const reset = useCallback(() => setState({ loading: false, error: null, result: null }), [])

  return { ...state, run, reset }
}
