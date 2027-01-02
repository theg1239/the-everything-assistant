import type { Metadata } from 'next'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { safeReturnPath } from '@/lib/safe-return-path'
import { FrontDoor } from '@/components/front-door'
import { LoginForm } from '@/components/login-form'
import { readSignInRequest, SIGN_IN_COOKIE } from '@/lib/sign-in-request'
import { invitation, linkPreview } from '@/lib/link-preview'

const FOOTER_LINKS = [
  ['/updates', 'updates'],
  ['/guidelines/terms', 'terms of service'],
  ['/guidelines/privacy', 'privacy policy'],
] as const

interface LoginPageProps {
  searchParams: Promise<{
    callbackUrl?: string | string[]
    error?: string | string[]
    guest?: string | string[]
  }>
}

function firstParam(value?: string | string[]): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

export async function generateMetadata({ searchParams }: LoginPageProps): Promise<Metadata> {
  const listening = firstParam((await searchParams).callbackUrl)?.startsWith('/listen/')
  const preview = listening
    ? linkPreview('listen', invitation)
    : linkPreview('home', {
        title: 'sign in',
        description:
          'sign in to the everything assistant for VIT students with Google or an email code to save chats and link VTOP.',
      })
  return {
    ...preview,
    robots: { index: false },
  }
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const [session, params, jar] = await Promise.all([auth(), searchParams, cookies()])
  const callbackUrl = safeReturnPath(firstParam(params.callbackUrl))

  if (session?.user) {
    redirect(callbackUrl)
  }

  return (
    <FrontDoor
      title="the everything assistant"
      links={FOOTER_LINKS.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          className="inline-flex min-h-[2.75rem] items-center text-[0.8125rem] text-muted-foreground transition-colors duration-150 hover:text-foreground"
        >
          {label}
        </Link>
      ))}
    >
      <LoginForm
        callbackUrl={callbackUrl}
        error={firstParam(params.error)}
        asked={readSignInRequest(jar.get(SIGN_IN_COOKIE)?.value)}
        guestUsed={firstParam(params.guest) === 'used' || callbackUrl.startsWith('/listen/')}
      />
    </FrontDoor>
  )
}
