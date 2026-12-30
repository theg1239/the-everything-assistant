'use server'

import { runAction } from '@/lib/action'
import { mergePreferences } from '@/lib/preferences'
import { preferencesPatchSchema, type UserPreferences } from '@/types/preferences'

export async function savePreferences(input: UserPreferences) {
  return runAction(
    { role: 'user', schema: preferencesPatchSchema, limit: null },
    input,
    async (actor, patch) => {
      const data = await mergePreferences(actor.id, patch)
      return data ? { ok: true, data } : { ok: false, code: 'not_found' }
    }
  )
}
