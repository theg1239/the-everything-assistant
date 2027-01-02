import * as z from 'zod'

const agentToolEntry = z.object({
  name: z.string(),
  title: z.string(),
  description: z.string(),
  untrusted: z.boolean(),
  inputSchema: z.record(z.string(), z.json()),
})
export type AgentToolEntry = z.infer<typeof agentToolEntry>

export const agentToolList = z.array(agentToolEntry)
export const agentToolCall = z.strictObject({ name: z.string().max(64), input: z.unknown() })
export const agentToolReply = z.object({ text: z.string() })
