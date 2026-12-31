import { descriptions } from '../tool-descriptions'
import { tool } from 'ai'
import * as z from 'zod'
import { memoryService } from './memory-service'

export function createMemoryTool(userId: string) {
  const saveMemoryInputSchema = z.object({
    memoryContent: z.string().describe(descriptions.saveMemory.memoryContent),
    memoryId: z.string().optional().describe(descriptions.saveMemory.memoryId),
    importance: z.number().optional().describe(descriptions.saveMemory.importance),
    tags: z.array(z.string()).optional().describe(descriptions.saveMemory.tags),
  })

  return {
    forgetMemories: tool({
      description: descriptions.forgetMemories.description,
      inputSchema: z.object({
        memoryIds: z
          .array(z.string().min(1).max(128))
          .min(1)
          .max(50)
          .describe(descriptions.forgetMemories.memoryIds),
      }),
      execute: async ({ memoryIds }, { abortSignal }) => {
        abortSignal?.throwIfAborted()
        try {
          const forgotten = await memoryService.deleteOwnedMemories(userId, memoryIds)
          return forgotten === new Set(memoryIds).size
            ? { success: true, forgotten }
            : { success: false, forgotten, error: 'Not every note with these ids exists.' }
        } catch {
          return { success: false, error: 'Nothing was removed.' }
        }
      },
    }),
    saveMemory: tool({
      description: descriptions.saveMemory.description,
      inputSchema: saveMemoryInputSchema,
      execute: async ({ memoryContent, memoryId, importance, tags }, { abortSignal }) => {
        abortSignal?.throwIfAborted()
        try {
          if (memoryId) {
            const updated = await memoryService.updateOwnedMemory(userId, memoryId, {
              content: memoryContent,
              importance,
              tags,
            })
            if (!updated) {
              return {
                success: false,
                error: `No saved memory has id "${memoryId}". Omit memoryId to create a new memory.`,
              }
            }
            return {
              success: true,
              memoryId: updated.id,
              message: 'Memory updated.',
              updated: true,
            }
          }

          const existing = await memoryService.findMemoryWithContent(userId, memoryContent)
          if (existing) {
            return {
              success: true,
              memoryId: existing.id,
              message: 'This memory is already saved.',
              updated: false,
            }
          }

          abortSignal?.throwIfAborted()
          const memory = await memoryService.createMemory(userId, {
            content: memoryContent.trim(),
            importance,
            tags: tags || [],
          })
          return {
            success: true,
            memoryId: memory.id,
            message: 'New memory saved successfully.',
            updated: false,
          }
        } catch (error) {
          return {
            success: false,
            error: 'Failed to save memory.',
          }
        }
      },
    }),
  }
}
