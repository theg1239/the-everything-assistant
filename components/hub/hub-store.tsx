'use client'

import { createContext, type ReactNode } from 'react'
import type { PersonalHubState } from '@/types/hub'

export const HubStateContext = createContext<Promise<PersonalHubState> | undefined>(undefined)

export function HubStoreProvider({
  children,
  initialState,
}: {
  children: ReactNode
  initialState?: Promise<PersonalHubState>
}) {
  return <HubStateContext.Provider value={initialState}>{children}</HubStateContext.Provider>
}
