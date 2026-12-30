import * as z from 'zod'

export const VTOP_USERNAME_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9._@-]{1,63}$/

export const VTOP_PASSWORD_MAX_LENGTH = 128

export const vtopUsernameSchema = z
  .string()
  .trim()
  .regex(VTOP_USERNAME_PATTERN, 'check your VTOP username.')

export const vtopPasswordSchema = z
  .string()
  .min(1, 'enter your VTOP password.')
  .max(VTOP_PASSWORD_MAX_LENGTH, `password must be at most ${VTOP_PASSWORD_MAX_LENGTH} characters.`)
  .refine(value => value.trim().length > 0, 'enter your VTOP password.')

export const vtopCredentialInputSchema = z.object({
  username: vtopUsernameSchema,
  password: vtopPasswordSchema,
})

export type VTOPCredentialInput = z.infer<typeof vtopCredentialInputSchema>

export const vtopCredentialStatusSchema = z.object({
  linked: z.boolean(),
  username: z.string().optional(),
})

export type VTOPCredentialStatus = z.infer<typeof vtopCredentialStatusSchema>

export const LEGACY_VTOP_CREDENTIALS_COOKIE = 'vtop_linked_credentials'
export const LEGACY_VTOP_MASTER_KEY_COOKIE = 'vtop_master_key'
export const LEGACY_VTOP_COOKIES = [
  LEGACY_VTOP_CREDENTIALS_COOKIE,
  LEGACY_VTOP_MASTER_KEY_COOKIE,
] as const
export const LEGACY_VTOP_COOKIE_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000
