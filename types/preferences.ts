import * as z from 'zod'

export const dailyBriefingSchema = z.object({
  overnight: z.boolean().optional(),
  wish: z.string().trim().max(1200).optional(),
  dismissTime: z.string().optional(),
  emailEnabled: z.boolean().optional(),
  emailTime: z.string().optional(),
})

export const backgroundConfigSchema = z.object({
  type: z.string().optional(),
  enabled: z.boolean().optional(),
})

export const userPreferencesSchema = z.object({
  followUpSuggestions: z.boolean().optional(),
  auroraBackground: z.boolean().optional(),
  backgroundConfig: backgroundConfigSchema.optional(),
  dailyBriefing: dailyBriefingSchema.optional(),
})

export type UserPreferences = z.infer<typeof userPreferencesSchema>

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
export const preferencesPatchSchema = userPreferencesSchema
  .extend({
    dailyBriefing: dailyBriefingSchema
      .extend({
        dismissTime: time.optional(),
        emailTime: time.optional(),
      })
      .optional(),
    backgroundConfig: backgroundConfigSchema
      .extend({ type: z.string().min(1).max(64).optional() })
      .optional(),
  })
  .refine(patch => Object.keys(patch).length > 0)

/** `GET /api/user/preferences` */
export const userPreferencesResponseSchema = z.object({
  preferences: userPreferencesSchema,
})

export type UserPreferencesResponse = z.infer<typeof userPreferencesResponseSchema>
