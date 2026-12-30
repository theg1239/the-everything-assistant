import * as z from 'zod'
import type { JsonValue } from '@/types/tools'

const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ])
)

export const mfaMethodSchema = z.enum(['email', 'authenticator', 'security_key'])
export type MfaMethod = z.infer<typeof mfaMethodSchema>

const webAuthnBaseSchema = z.object({
  id: z.string().min(1),
  rawId: z.string().min(1),
  type: z.literal('public-key'),
  clientExtensionResults: z.record(z.string(), jsonValueSchema).optional(),
})

export const webAuthnRegistrationCredentialSchema = webAuthnBaseSchema.extend({
  response: z.object({
    attestationObject: z.string().min(1),
    clientDataJSON: z.string().min(1),
  }),
})

export type WebAuthnRegistrationCredential = z.infer<typeof webAuthnRegistrationCredentialSchema>

export const webAuthnAuthenticationCredentialSchema = webAuthnBaseSchema.extend({
  response: z.object({
    authenticatorData: z.string().min(1),
    clientDataJSON: z.string().min(1),
    signature: z.string().min(1),
    userHandle: z.string().nullable().optional(),
  }),
})

export type WebAuthnAuthenticationCredential = z.infer<
  typeof webAuthnAuthenticationCredentialSchema
>

export const startMfaSchema = z.object({ method: mfaMethodSchema, changing: z.boolean() })
export const confirmMfaSchema = z.discriminatedUnion('method', [
  z.object({
    method: z.enum(['authenticator', 'email']),
    changing: z.boolean(),
    code: z.string().regex(/^\d{6}$/),
  }),
  z.object({
    method: z.literal('security_key'),
    changing: z.boolean(),
    credential: webAuthnRegistrationCredentialSchema,
  }),
])
export type StartMfa = z.infer<typeof startMfaSchema>
export type ConfirmMfa = z.infer<typeof confirmMfaSchema>

export const mfaVerifyRequestSchema = z.object({
  code: z.string().min(1).optional(),
  backupCode: z.string().min(1).optional(),
})
export type MfaVerifyRequest = z.infer<typeof mfaVerifyRequestSchema>

export const webAuthnVerifyAuthSchema = z.object({
  credential: webAuthnAuthenticationCredentialSchema,
})
export type WebAuthnVerifyAuthRequest = z.infer<typeof webAuthnVerifyAuthSchema>

/** `GET /api/user/mfa` (`mfaMethod` is a free-form DB column; unknown values read as null). */
export const mfaStatusResponseSchema = z.object({
  mfaEnabled: z.boolean(),
  mfaMethod: mfaMethodSchema.nullable().catch(null),
  hasBackupCodes: z.boolean(),
  backupCodesCount: z.number(),
  availability: z
    .object({ email: z.boolean(), authenticator: z.boolean(), security_key: z.boolean() })
    .optional(),
})
export type MfaStatusResponse = z.infer<typeof mfaStatusResponseSchema>

/**
 * `POST /api/user/mfa/webauthn/authenticate` (no credential in the body):
 * `PublicKeyCredentialRequestOptionsJSON` from `@simplewebauthn/server`.
 */
export const webAuthnRequestOptionsSchema = z.object({
  challenge: z.string(),
  timeout: z.number().optional(),
  rpId: z.string().optional(),
  allowCredentials: z
    .array(
      z.object({
        id: z.string(),
        type: z.literal('public-key'),
        transports: z.array(z.string()).optional(),
      })
    )
    .optional(),
  userVerification: z.enum(['required', 'preferred', 'discouraged']).optional(),
})

export const MFA_STEP_UP_REQUIRED = 'MFA_STEP_UP_REQUIRED'

/** `deleteAccountAction()` (`app/actions/account.ts`) result. */
export type DeleteAccountResult = { ok: true } | { ok: false; error: typeof MFA_STEP_UP_REQUIRED }

/**
 * `POST /api/auth/mfa-verify`,
 * `POST /api/user/mfa/webauthn/verify-auth` (and `/webauthn/authenticate` with a credential):
 * on success the current session is recorded as MFA-verified server-side.
 */
export const mfaChallengeResponseSchema = z.object({
  success: z.literal(true),
  message: z.string().optional(),
})
export type MfaChallengeResponse = z.infer<typeof mfaChallengeResponseSchema>

/**
 * `POST /api/user/mfa/email-code`: emails a single-use 6-digit code (valid 10 min) for users
 * whose method is `email`. `sent: false` means a code was sent less than a minute ago.
 */
export const mfaEmailCodeResponseSchema = z.object({
  success: z.literal(true),
  sent: z.boolean(),
  message: z.string().optional(),
})
export type MfaEmailCodeResponse = z.infer<typeof mfaEmailCodeResponseSchema>
