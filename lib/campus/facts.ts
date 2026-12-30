import type { CampusState, Fact } from './types'

/**
 * Every value a page may refer to at this moment, including ones that move with the clock such as
 * `next_class` and `next_in`. Pure, so the server, the browser and the email agree.
 */
export function campusFacts(_state: CampusState, _now: Date): Fact[] {
  throw new Error('campus facts are not built yet')
}
