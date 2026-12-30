import * as z from 'zod'

export const autoSaveFilterSchema = z.enum(['low', 'medium', 'high'])

export const memoryResponseSchema = z.object({
  id: z.string(),
  userId: z.string(),
  content: z.string(),
  tags: z.array(z.string()),
  importance: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  lastUsedAt: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type MemoryResponse = z.infer<typeof memoryResponseSchema>

export const memoriesResponseSchema = z.array(memoryResponseSchema)

export const memorySettingsResponseSchema = z.object({
  isEnabled: z.boolean(),
  autoSave: z.boolean(),
  autoSaveFilter: autoSaveFilterSchema.catch('medium'),
  maxTokens: z.number(),
  maxOutputTokens: z.number(),
})

export type MemorySettingsResponse = z.infer<typeof memorySettingsResponseSchema>
