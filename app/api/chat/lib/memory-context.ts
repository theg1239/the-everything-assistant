import { hasVTOPCredentials } from '@/lib/vtop-credential-store'
import { memoryService } from '@/lib/memory/memory-service'
import { campusBrief } from '@/lib/campus/brief'
import { readCampus } from '@/lib/campus/store'
import { chatInstructions, referenceMessage } from '@/lib/prompts'

export async function buildMemoryContext(userId: string) {
  const now = new Date()
  const [memoryEnabled, memories, { linked }, records] = await Promise.all([
    memoryService.isMemoryEnabled(userId),
    memoryService.getMemoriesForPrompt(userId, 100),
    hasVTOPCredentials(userId).catch(() => ({ linked: undefined })),
    readCampus(userId)
      .then(state => (state.linked ? campusBrief(state, now) : null))
      .catch(() => null),
  ])
  const session = { guest: false, memoryEnabled, linked } as const
  return {
    linked,
    memoryEnabled,
    instructions: chatInstructions(session, now),
    notes: referenceMessage(
      session,
      memories.map(m => ({ ...m, updatedAt: m.updatedAt.toISOString() })),
      records
    ),
  }
}
