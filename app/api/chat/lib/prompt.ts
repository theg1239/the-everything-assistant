import { chatInstructions } from '@/lib/prompts'

export function buildSystemPrompt(options: {
  memoryContext: string
  isMemoryEnabled: boolean
  sessionUser?: { isGuest?: boolean }
  channel?: string
}) {
  const session = options.sessionUser?.isGuest
    ? ({ guest: true } as const)
    : ({ guest: false, memoryEnabled: options.isMemoryEnabled } as const)
  return { systemMessages: chatInstructions(session, new Date()) }
}
