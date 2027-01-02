'use client'

import { createContext, useContext, type ReactNode } from 'react'

export interface Flags {
  admin: boolean
  planner: boolean
  notice: string | null
  guests: boolean
  emailSignIn: boolean
  uploads: boolean
  thinkHarder: boolean
  music: boolean
  rooms: boolean
  agentTools: boolean
}

const FlagsContext = createContext<Flags>({
  admin: false,
  planner: false,
  notice: null,
  guests: true,
  emailSignIn: true,
  uploads: true,
  thinkHarder: true,
  music: true,
  rooms: true,
  agentTools: true,
})

export const useFlags = () => useContext(FlagsContext)

export function FlagsProvider({ value, children }: { value: Flags; children: ReactNode }) {
  return <FlagsContext value={value}>{children}</FlagsContext>
}
