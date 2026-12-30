import type { CampusState } from './types'

/** Everything stored for one student, in one round trip. Never contacts VTOP. */
export async function readCampus(_userId: string): Promise<CampusState> {
  throw new Error('campus store is not built yet')
}
