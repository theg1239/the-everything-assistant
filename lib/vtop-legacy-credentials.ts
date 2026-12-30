import CryptoJS from 'crypto-js'
import * as z from 'zod'

export interface LegacyVTOPCredentials {
  username: string
  password: string
  savedAt: number
}

const legacyCookieSchema = z.object({
  username: z.string(),
  encryptedPassword: z.string().min(1),
  timestamp: z.number().finite(),
})

function decodeCookieValue(value: string): string {
  if (!value.includes('%')) return value
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export function decryptLegacyVTOPCookies(
  credentialsCookie: string | null | undefined,
  masterKeyCookie: string | null | undefined
): LegacyVTOPCredentials | null {
  if (!credentialsCookie || !masterKeyCookie) return null
  try {
    const parsedJson: unknown = JSON.parse(decodeCookieValue(credentialsCookie))
    const parsed = legacyCookieSchema.safeParse(parsedJson)
    if (!parsed.success) return null
    const padded = CryptoJS.AES.decrypt(
      parsed.data.encryptedPassword,
      decodeCookieValue(masterKeyCookie),
      { padding: CryptoJS.pad.NoPadding }
    )
    const value = padded.clone()
    CryptoJS.pad.Pkcs7.unpad(value)
    if (value.sigBytes < 1 || value.sigBytes >= padded.sigBytes) return null
    const canonical = value.clone()
    canonical.clamp()
    CryptoJS.pad.Pkcs7.pad(canonical, 4)
    if (canonical.toString() !== padded.toString()) return null
    const password = value.toString(CryptoJS.enc.Utf8)
    if (!password) return null
    return { username: parsed.data.username, password, savedAt: parsed.data.timestamp }
  } catch {
    return null
  }
}
