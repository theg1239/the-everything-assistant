import * as z from 'zod'

export const apiMessageSchema = z
  .object({
    error: z.string().optional().catch(undefined),
    message: z.string().optional().catch(undefined),
  })
  .catch({})

export type ApiMessage = z.infer<typeof apiMessageSchema>
