import type { CampusPart, PartStatus } from './types'

export type SyncOptions = {
  /** Defaults to every part whose data is older than its own limit. */
  parts?: readonly CampusPart[]
  /** Refresh even when the stored data is still fresh. */
  force?: boolean
  onPart?: (part: CampusPart, status: PartStatus) => void
  signal?: AbortSignal
}

/**
 * Refreshes one student with one VTOP login and records what changed.
 * `link`: no usable login, `busy`: another sync holds the claim, `unavailable`: VTOP is down.
 */
export async function syncCampus(
  _userId: string,
  _options: SyncOptions = {}
): Promise<'ok' | 'link' | 'busy' | 'unavailable'> {
  throw new Error('campus sync is not built yet')
}
