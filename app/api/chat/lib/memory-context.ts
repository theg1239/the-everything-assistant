import { hasVTOPCredentials } from '@/lib/vtop-credential-store'
import { memoryService } from '@/lib/memory/memory-service'
import { chatInstructions, memoryMessage } from '@/lib/prompts'

export async function buildMemoryContext(userId: string) {
  const [memoryEnabled, memories, { linked }] = await Promise.all([
    memoryService.isMemoryEnabled(userId),
    memoryService.getMemoriesForPrompt(userId, 100),
    hasVTOPCredentials(userId).catch(() => ({ linked: undefined })),
  ])
  const session = { guest: false, memoryEnabled, linked } as const
  return {
    linked,
    memoryEnabled,
    instructions: chatInstructions(session, new Date()),
    notes: memoryMessage(
      session,
      memories.map(m => ({ ...m, updatedAt: m.updatedAt.toISOString() }))
    ),
  }
}
