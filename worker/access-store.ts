import { exports as workerExports } from 'cloudflare:workers'
import type { AccessStore } from '../lib/access-state'

export function getAccessStore(): AccessStore | null {
  return workerExports.AccessState ?? null
}
