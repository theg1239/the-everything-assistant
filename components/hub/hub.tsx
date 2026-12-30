'use client'

import HubShell from './hub-shell'
import type {
  HubSyncBatchResult,
  PersonalHubState,
  HubVTOPCommand,
  HubVTOPRefreshResult,
} from '@/types/hub'
import type { Result } from '@/lib/action'
export type HubActionHandlers = {
  refreshState: () => Promise<Result<PersonalHubState>>
  syncBatch: (commands?: HubVTOPCommand[]) => Promise<Result<HubSyncBatchResult>>
  refreshVTOP: (command: HubVTOPCommand) => Promise<HubVTOPRefreshResult>
  runTool: (toolName: string, args?: Record<string, unknown>) => Promise<Result<unknown>>
}

export interface HubProps {
  isOpen: boolean
  onClose: () => void
  onLink: () => void
  actions: HubActionHandlers
}

export default function Hub(props: HubProps) {
  return props.isOpen ? <HubShell {...props} /> : null
}
