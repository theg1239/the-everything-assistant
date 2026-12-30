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

const sessionMfaMethodSchema = mfaMethodSchema.nullable().catch(null)

const SPOTIFY_LINK_REQUIRES_SIGN_IN = '/login?error=SpotifyLinkRequiresSignIn'
const SPOTIFY_ALREADY_LINKED = '/?error=SpotifyAlreadyLinked'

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

async function allowSignIn(
  provider: string,
  providerAccountId: string,
  profile: unknown
): Promise<boolean | string> {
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

  if (current && ownerId !== current.id && !current.fullyAuthenticated) return false
  return true
}

function ownsGoogleMailbox(profile: unknown): string | null {
  if (!isRecord(profile) || profile.email_verified !== true) return null
  const { email, hd } = profile
  if (typeof email !== 'string') return null
  return email.toLowerCase().endsWith('@gmail.com') || (typeof hd === 'string' && hd)
    ? email.toLowerCase()
    : null
}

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
        session.user.mfaMethod = mfaEnabled
          ? sessionMfaMethodSchema.parse(mfa?.mfaMethod ?? null)
          : null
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
      try {
        const jar = await cookies()
        for (const name of LEGACY_VTOP_COOKIES) {
          if (jar.has(name)) jar.delete({ name, path: '/' })
        }
      } catch {}
    },
  },
  pages: {
    signIn: '/login',
  },
}

export interface SessionMfaState {
  required: boolean
  verified: boolean
}

export type SessionAllowingPendingMfa = Session & { mfa: SessionMfaState }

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

export const auth = cacheRequest(async (): Promise<Session | null> => {
  const session = await authAllowingPendingMfa()
  if (!session) return null
  if (session.mfa.required && !session.mfa.verified) return null
  return session
})
