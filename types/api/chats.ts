import * as z from 'zod'

/** Response schemas for `app/api/chats/**`, as they arrive over JSON (dates serialized). */

/** One entry of `GET /api/chats` (also the `newChatCreated` event detail). */
export const chatSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  path: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type ChatSummary = z.infer<typeof chatSummarySchema>

/** `GET /api/chats?limit&offset[&archived=true]` */
export const chatSummariesResponseSchema = z.array(chatSummarySchema)

/** `GET /api/chats/[id]/title` */
export const chatTitleResponseSchema = z.object({
  id: z.string(),
  title: z.string(),
  updatedAt: z.string(),
})

/** A stored tool invocation as `lib/db` returns it (`readToolInvocations`). */
const storedToolInvocationSchema = z.object({
  toolCallId: z.string(),
  toolName: z.string(),
  args: z.record(z.string(), z.unknown()).optional(),
  result: z.unknown().optional(),
  state: z.enum(['partial-call', 'call', 'result', 'error']).optional(),
  error: z.string().optional(),
})

/** A stored file attachment as `lib/db` returns it (`readAttachments`). */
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
