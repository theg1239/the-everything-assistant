import * as z from 'zod'

export const chatSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  path: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type ChatSummary = z.infer<typeof chatSummarySchema>

export const chatSummariesResponseSchema = z.array(chatSummarySchema)

export const chatTitleResponseSchema = z.object({
  id: z.string(),
  title: z.string(),
  updatedAt: z.string(),
})

const storedToolInvocationSchema = z.object({
  toolCallId: z.string(),
  toolName: z.string(),
  args: z.record(z.string(), z.unknown()).optional(),
  result: z.unknown().optional(),
  state: z.enum(['partial-call', 'call', 'result', 'error']).optional(),
  error: z.string().optional(),
})

const storedAttachmentSchema = z.object({
  url: z.string(),
  name: z.string().nullish(),
  contentType: z.string(),
})

export const storedMessagesSchema = z.array(
  z.object({
    id: z.string(),
    role: z.enum(['system', 'user', 'assistant']),
    content: z.string(),
    toolInvocations: z.array(storedToolInvocationSchema).optional(),
    attachments: z.array(storedAttachmentSchema).optional(),
    createdAt: z.string(),
    metadata: z.object({ vote: z.boolean() }).optional(),
  })
)
