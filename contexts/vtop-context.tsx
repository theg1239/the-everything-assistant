'use client'

import { createContext, useContext, useMemo, type ReactNode } from 'react'
import type { TaskCard } from '@/lib/vtop-contract'

type Output = (tool: string, toolCallId: string, output: TaskCard) => void
const VtopOutput = createContext<Output | undefined>(undefined)
const LatestCalls = createContext<ReadonlyMap<string, string>>(new Map())

export function VTOPProvider({
  children,
  output,
  calls = '',
}: {
  children: ReactNode
  output?: Output
  calls?: string
}) {
  const latest = useMemo(
    () => new Map(calls.split(' ').map(call => call.split('=') as [string, string])),
    [calls]
  )
  return (
    <LatestCalls value={latest}>
      <VtopOutput value={output}>{children}</VtopOutput>
    </LatestCalls>
  )
}
export const useVtopOutput = () => useContext(VtopOutput)

export function useReplaced(taskId: string, callId: string) {
  const latest = useContext(LatestCalls).get(taskId)
  return !!latest && latest !== callId
}
