import * as z from 'zod'

const title = z.string().trim().min(1).max(200)
const body = z.string().trim().min(1).max(60000)

export const feedbackRequestSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('feedback'), title, body }),
  z.object({
    type: z.literal('contribution'),
    contribution: z.object({ title: title.optional(), body }),
  }),
])

export type FeedbackRequest = z.infer<typeof feedbackRequestSchema>

/** `GET /api/knowledge`: rows of `vit_rag_chunks` (`id` is a uuid, `metadata` is jsonb). */
export const knowledgeChunksResponseSchema = z.array(
  z.object({
    id: z.string(),
    chunk: z.string(),
    metadata: z.unknown(),
  })
)

export type KnowledgeChunk = z.infer<typeof knowledgeChunksResponseSchema>[number]
