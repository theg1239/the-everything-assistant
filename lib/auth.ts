import { cacheRequest } from '@/lib/runtime'
import { cookies } from 'next/headers'
import { LEGACY_VTOP_COOKIES } from '@/lib/vtop-credential-schema'
import type { Account, NextAuthOptions, Session } from 'next-auth'
import { getServerSession } from 'next-auth/next'
import GoogleProvider from 'next-auth/providers/google'
import SpotifyProvider from 'next-auth/providers/spotify'
import { PrismaAdapter } from '@next-auth/prisma-adapter'
import { prisma } from '@/lib/prisma'
import { isRecord } from '@/lib/json'
import { mfaMethodSchema } from '@/types/api/mfa'
import {
  clearSessionVerificationForToken,
  getCurrentSessionVerification,
  readSessionToken,
} from '@/lib/session'

type GoogleAuthProvider = ReturnType<typeof GoogleProvider>
type SpotifyAuthProvider = ReturnType<typeof SpotifyProvider>
type AuthProvider = GoogleAuthProvider | SpotifyAuthProvider

const inferredNextAuthUrl =
  process.env.NEXTAUTH_URL?.trim() ||
  process.env.AUTH_URL?.trim() ||
  process.env.APP_URL?.trim() ||
  process.env.NEXT_PUBLIC_BASE_URL?.trim() ||
  ''

if (!process.env.NEXTAUTH_URL && inferredNextAuthUrl) {
  process.env.NEXTAUTH_URL = inferredNextAuthUrl
}

const providers: AuthProvider[] = [
  GoogleProvider({
    clientId: process.env.GOOGLE_CLIENT_ID ?? '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
    // Never attach a Google login to an existing user just because the e-mail matches.
    allowDangerousEmailAccountLinking: false,
    authorization: {
      params: {
        prompt: 'consent',
        access_type: 'offline',
        response_type: 'code',
      },
    },
  }) satisfies GoogleAuthProvider,
]

const hasSpotifyCreds = Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET)

if (hasSpotifyCreds) {
  providers.push(
    // Link-only: see `allowSignIn` (Spotify e-mails are unverified, so it must never
    // create or sign in to an account on its own).
    SpotifyProvider({
      clientId: process.env.SPOTIFY_CLIENT_ID ?? '',
      clientSecret: process.env.SPOTIFY_CLIENT_SECRET ?? '',
      allowDangerousEmailAccountLinking: false,
      authorization:
        'https://accounts.spotify.com/authorize?scope=user-read-currently-playing%20user-read-playback-state%20user-modify-playback-state',
    }) satisfies SpotifyAuthProvider
  )
} else {
  if (process.env.NODE_ENV !== 'production') {
    console.warn('Spotify credentials not set; Spotify integration is disabled')
  }
}

/** `User.mfaMethod` is a free-form column; anything unrecognised is exposed as null. */
const sessionMfaMethodSchema = mfaMethodSchema.nullable().catch(null)

const SPOTIFY_LINK_REQUIRES_SIGN_IN = '/login?error=SpotifyLinkRequiresSignIn'
const SPOTIFY_ALREADY_LINKED = '/?error=SpotifyAlreadyLinked'

/**
 * The user behind the request's session cookie (valid, unexpired session) and whether that
 * session has passed MFA when required. Used in the OAuth callback, where `getServerSession`
 * isn't available; next-auth links the incoming account to this user if it's new.
 */
async function cookieSessionUser(): Promise<{ id: string; fullyAuthenticated: boolean } | null> {
  const sessionToken = await readSessionToken()
  if (!sessionToken) return null
  const session = await prisma.session.findUnique({
    where: { sessionToken },
    select: { expires: true, user: { select: { id: true, mfaEnabled: true } } },
  })
  if (!session || session.expires.getTime() <= Date.now()) return null
  const { id, mfaEnabled } = session.user
  return {
    id,
    fullyAuthenticated: !mfaEnabled || (await getCurrentSessionVerification(id)) !== null,
  }
}

async function linkedUserId(provider: string, providerAccountId: string): Promise<string | null> {
  const account = await prisma.account.findUnique({
    where: { provider_providerAccountId: { provider, providerAccountId } },
    select: { userId: true },
  })
  return account?.userId ?? null
}

/**
 * Account-linking policy (both providers set `allowDangerousEmailAccountLinking: false`, so
 * next-auth never merges accounts by e-mail):
 * - Spotify is link-only: it needs an existing, MFA-verified session and can never create a
 *   user or start a session by itself (Spotify e-mails are unverified).
 * - Google must report a verified e-mail.
 * - No provider may link a new account to a session that hasn't passed MFA yet.
 */
async function allowSignIn(
  provider: string,
  providerAccountId: string,
  profile: unknown
): Promise<boolean | string> {
  // Independent reads (session behind the cookie, current owner of the incoming account).
  const [current, ownerId] = await Promise.all([
    cookieSessionUser(),
    linkedUserId(provider, providerAccountId),
  ])

  if (provider === 'spotify') {
    if (!current?.fullyAuthenticated) return SPOTIFY_LINK_REQUIRES_SIGN_IN
    if (ownerId && ownerId !== current.id) return SPOTIFY_ALREADY_LINKED
    return true
  }

  if (provider === 'google' && isRecord(profile) && profile.email_verified === false) {
    return false
  }

  // With a session cookie present, next-auth links an unseen account to that user.
  if (current && ownerId !== current.id && !current.fullyAuthenticated) return false
  return true
}

/** Google runs this mailbox, so its word that the address is verified is enough. */
function ownsGoogleMailbox(profile: unknown): string | null {
  if (!isRecord(profile) || profile.email_verified !== true) return null
  const { email, hd } = profile
  if (typeof email !== 'string') return null
  return email.toLowerCase().endsWith('@gmail.com') || (typeof hd === 'string' && hd)
    ? email.toLowerCase()
    : null
}

/**
 * Someone who first signed in with an emailed code can use Google with the same address later.
 * next-auth reads the account again after this, finds it and signs them in.
 */
async function attachGoogle(account: Account, profile: unknown) {
  const email = ownsGoogleMailbox(profile)
  if (!email || (await cookieSessionUser())) return
  if (await linkedUserId(account.provider, account.providerAccountId)) return
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, image: true, accounts: { where: { provider: 'google' }, take: 1 } },
  })
  if (!user || user.accounts.length) return
  await prisma.account.create({
    data: {
      userId: user.id,
      type: account.type,
      provider: account.provider,
      providerAccountId: account.providerAccountId,
      refresh_token: account.refresh_token,
      access_token: account.access_token,
      expires_at: account.expires_at,
      token_type: account.token_type,
      scope: account.scope,
      id_token: account.id_token,
    },
  })
  if (isRecord(profile) && !user.image)
    await prisma.user.update({
      where: { id: user.id },
      data: {
        name: typeof profile.name === 'string' ? profile.name : undefined,
        image: typeof profile.picture === 'string' ? profile.picture : undefined,
      },
    })
}

/** The adapter's session (`events.signOut`) carries the raw token for database sessions. */
function adapterSessionToken(session: unknown): string | null {
  return isRecord(session) && typeof session.sessionToken === 'string' ? session.sessionToken : null
}

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  providers,
  session: {
    strategy: 'database',
  },
  callbacks: {
    signIn: async ({ account, profile }) => {
      if (!account) return true
      const allowed = await allowSignIn(account.provider, account.providerAccountId, profile)
      if (allowed === true && account.provider === 'google') await attachGoogle(account, profile)
      return allowed
    },
    session: async ({ session, user }) => {
      if (session.user) {
        // The Prisma adapter loads the full user row with the session, so the MFA
        // flag and method are normally already here; only query if the flag is missing.
        const inlineMfaEnabled =
          'mfaEnabled' in user && typeof user.mfaEnabled === 'boolean' ? user.mfaEnabled : undefined
        const mfa =
          inlineMfaEnabled === undefined
            ? await prisma.user.findUnique({
                where: { id: user.id },
                select: { mfaEnabled: true, mfaMethod: true },
              })
            : {
                mfaEnabled: inlineMfaEnabled,
                mfaMethod: 'mfaMethod' in user ? user.mfaMethod : null,
              }
        const mfaEnabled = mfa?.mfaEnabled ?? false

        session.user.id = user.id
        session.user.mfaRequired = mfaEnabled
        // Which factor the challenge asks for (not a secret), so the client can start it (e.g.
        // request the email code) without first fetching `GET /api/user/mfa`. Unknown DB values
        // read as null, like that endpoint.
        session.user.mfaMethod = mfaEnabled
          ? sessionMfaMethodSchema.parse(mfa?.mfaMethod ?? null)
          : null
        // Only MFA users need this read. A failed read leaves the session unverified.
        session.user.mfaVerified = mfaEnabled
          ? (await getCurrentSessionVerification(user.id)) !== null
          : false
      }
      return session
    },
  },
  events: {
    signOut: async ({ session }) => {
      const sessionToken = adapterSessionToken(session)
      if (sessionToken) await clearSessionVerificationForToken(sessionToken)
      // Legacy client-side VTOP credential cookies weren't bound to a user; never
      // leave them behind for the next person on a shared browser.
      try {
        const jar = await cookies()
        for (const name of LEGACY_VTOP_COOKIES) {
          if (jar.has(name)) jar.delete({ name, path: '/' })
        }
      } catch {
        // Outside a request scope (no cookie store); nothing to clear.
      }
    },
  },
  pages: {
    signIn: '/login',
  },
}

export interface SessionMfaState {
  /** The user has MFA enabled. */
  required: boolean
  /** This session has passed MFA (always `false` when not required). */
  verified: boolean
}

export type SessionAllowingPendingMfa = Session & { mfa: SessionMfaState }

/**
 * The session even if it still has to pass MFA, plus its MFA state. Only for the MFA
 * challenge flow (MFA endpoints, the root layout seeding `useSession()`); everything else
 * must use {@link auth}. Memoised per request in Server Components.
 */
export const authAllowingPendingMfa = cacheRequest(
  async (): Promise<SessionAllowingPendingMfa | null> => {
    const session = await getServerSession(authOptions)
    if (!session?.user) return null
    return {
      ...session,
      mfa: {
        required: session.user.mfaRequired === true,
        verified: session.user.mfaVerified === true,
      },
    }
  }
)

/**
 * Current session, or `null` if signed out **or the user has MFA enabled and this session
 * hasn't passed it yet** (MFA is enforced here, server-side, for every caller). Memoised per
 * request in Server Components / layouts via React `cache`, so the layout, page and loaders
 * share one lookup. Prefer this over calling `getServerSession(authOptions)` directly.
 */
export const auth = cacheRequest(async (): Promise<Session | null> => {
  const session = await authAllowingPendingMfa()
  if (!session) return null
  if (session.mfa.required && !session.mfa.verified) return null
  return session
})
