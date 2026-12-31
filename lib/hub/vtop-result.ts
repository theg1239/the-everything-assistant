import * as z from 'zod'

export const vtopResultSchema = z.object({
  command: z.string(),
  title: z.string(),
  summary: z.string(),
  formatted_content: z.string().optional(),
  structured_data: z
    .object({
      data: z.unknown().optional(),
    })
    .loose()
    .optional(),
  meta: z
    .object({
      fetchedAt: z.string(),
      notes: z.string().optional(),
    })
    .optional(),
})

export type VTOPFormattedResult = z.infer<typeof vtopResultSchema>
