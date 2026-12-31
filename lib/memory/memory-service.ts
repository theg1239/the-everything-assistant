import { prisma } from '@/lib/prisma'
import type {
  Memory as MemoryRow,
  MemorySettings as MemorySettingsRow,
} from '@/prisma/generated/client'
import * as z from 'zod'

export type MemoryImportance = 1 | 2 | 3 | 4 | 5

export const memorySchema = z.object({
  content: z.string().min(1, 'Memory content is required').max(1000, 'Memory is too long'),
  tags: z.array(z.string().max(100)).max(50).optional(),
  importance: z.int().min(1).max(5).optional(),
})

export const memorySettingsSchema = z.object({
  isEnabled: z.boolean().optional(),
  maxTokens: z.int().min(100).max(10000).optional(),
  maxOutputTokens: z.int().min(100).max(10000).optional(),
  autoSave: z.boolean().optional(),
  autoSaveFilter: z.enum(['low', 'medium', 'high']).optional(),
})

export interface Memory {
  id: string
  userId: string
  content: string
  tags: string[]
  importance: MemoryImportance
  lastUsedAt: Date
  createdAt: Date
  updatedAt: Date
}

const toImportance = (value: number): MemoryImportance => {
  const rounded = Math.round(value)
  if (rounded <= 1) return 1
  if (rounded === 2) return 2
  if (rounded === 3) return 3
  if (rounded === 4) return 4
  return 5
}

const toMemory = (row: MemoryRow): Memory => ({
  id: row.id,
  userId: row.userId,
  content: row.content,
  tags: row.tags,
  importance: toImportance(row.importance),
  lastUsedAt: row.lastUsedAt,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
})

export class MemoryService {
  private toMemorySettingsResponse({
    isEnabled,
    maxTokens,
    autoSave,
    autoSaveFilter,
  }: MemorySettingsRow) {
    return { isEnabled, maxTokens, maxOutputTokens: maxTokens, autoSave, autoSaveFilter }
  }

  async createMemory(userId: string, data: z.infer<typeof memorySchema>): Promise<Memory> {
    const { content, tags = [], importance = 3 } = memorySchema.parse(data)
    const created = await prisma.memory.create({
      data: { userId, content, tags, importance, lastUsedAt: new Date() },
    })
    return toMemory(created)
  }

  async getUserMemories(userId: string, { page = 1, pageSize = 20 } = {}): Promise<Memory[]> {
    const skip = (page - 1) * pageSize

    const rows = await prisma.memory.findMany({
      where: { userId, retiredAt: null },
      orderBy: [{ importance: 'desc' }, { lastUsedAt: 'desc' }, { id: 'desc' }],
      skip,
      take: pageSize,
    })
    return rows.map(toMemory)
  }

  async isMemoryEnabled(userId: string): Promise<boolean> {
    const settings = await prisma.memorySettings.findUnique({
      where: { userId },
      select: { isEnabled: true },
    })
    return settings?.isEnabled ?? true
  }

  async getMemoriesForPrompt(
    userId: string,
    limit: number
  ): Promise<Array<{ id: string; content: string; updatedAt: Date }>> {
    return prisma.memory.findMany({
      where: { userId, retiredAt: null },
      orderBy: [{ importance: 'desc' }, { lastUsedAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: { id: true, content: true, updatedAt: true },
    })
  }

  async getUserMemorySettings(userId: string) {
    const row = await prisma.memorySettings.findUnique({ where: { userId } })
    return row
      ? this.toMemorySettingsResponse(row)
      : {
          isEnabled: true,
          maxTokens: 2000,
          maxOutputTokens: 2000,
          autoSave: true,
          autoSaveFilter: 'medium',
        }
  }

  async updateMemorySettings(userId: string, data: Partial<z.infer<typeof memorySettingsSchema>>) {
    const settings = memorySettingsSchema.partial().parse(data)
    const resolvedMaxTokens = settings.maxTokens ?? settings.maxOutputTokens
    const { maxTokens: _maxTokens, maxOutputTokens: _maxOutputTokens, ...rest } = settings
    const dbSettings =
      resolvedMaxTokens === undefined ? rest : { ...rest, maxTokens: resolvedMaxTokens }

    const result = await prisma.memorySettings.upsert({
      where: { userId },
      update: dbSettings,
      create: {
        userId,
        ...dbSettings,
      },
    })

    return this.toMemorySettingsResponse(result)
  }

  async updateOwnedMemory(
    userId: string,
    memoryId: string,
    patch: Partial<z.infer<typeof memorySchema>>
  ): Promise<Memory | null> {
    const { content, tags, importance } = memorySchema.partial().parse(patch)
    const [updated] = await prisma.memory.updateManyAndReturn({
      where: { id: memoryId, userId, retiredAt: null },
      data: {
        ...(content !== undefined ? { content } : {}),
        ...(tags !== undefined ? { tags } : {}),
        ...(importance ? { importance } : {}),
        lastUsedAt: new Date(),
      },
    })
    return updated ? toMemory(updated) : null
  }

  async deleteOwnedMemories(userId: string, memoryIds: string[]): Promise<number> {
    const { count } = await prisma.memory.deleteMany({ where: { id: { in: memoryIds }, userId } })
    return count
  }

  async findMemoryWithContent(userId: string, content: string): Promise<Memory | null> {
    const row = await prisma.memory.findFirst({
      where: { userId, retiredAt: null, content: content.trim() },
    })
    return row ? toMemory(row) : null
  }
}

export const memoryService = new MemoryService()
