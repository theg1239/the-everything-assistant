import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { safeReturnPath } from '@/lib/safe-return-path'
import { FrontDoor } from '@/components/front-door'
import { LoginForm } from '@/components/login-form'

export const metadata: Metadata = {
  title: 'sign in',
  description: 'Sign in to The Everything Assistant.',
}

const FOOTER_LINKS = [
  ['/updates', 'updates'],
  ['/guidelines/terms', 'terms of service'],
  ['/guidelines/privacy', 'privacy policy'],
] as const

interface LoginPageProps {
  searchParams: Promise<{
    callbackUrl?: string | string[]
    error?: string | string[]
  }>
}

function firstParam(value?: string | string[]): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const [session, params] = await Promise.all([auth(), searchParams])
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
      <LoginForm callbackUrl={callbackUrl} error={firstParam(params.error)} />
    </FrontDoor>
  )
}
