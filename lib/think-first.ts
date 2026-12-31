import { providerOptions } from './ai'
import type { LanguageRole } from './model-registry'

type Step = { toolCalls: readonly { toolName: string }[] }

export async function deeperAfterAsking(role: LanguageRole) {
  const deeper = await providerOptions(role, 'medium')
  return (steps: readonly Step[]) =>
    steps.some(step => step.toolCalls.some(call => call.toolName === 'thinkFirst'))
      ? { providerOptions: deeper }
      : {}
}
