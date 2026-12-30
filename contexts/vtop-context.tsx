'use client'

import { createContext, useContext, type ReactNode } from 'react'
import type { TaskCard } from '@/lib/vtop-contract'

type Output = (tool: string, toolCallId: string, output: TaskCard) => void
const VtopOutput = createContext<Output | undefined>(undefined)
export function VTOPProvider({ children, output }: { children: ReactNode; output?: Output }) {
  return <VtopOutput.Provider value={output}>{children}</VtopOutput.Provider>
}
export const useVtopOutput = () => useContext(VtopOutput)
