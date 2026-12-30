import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { safeReturnPath } from '@/lib/safe-return-path'
import { CampusTower } from '@/components/campus-tower'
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
    <div className="relative flex min-h-[100dvh] flex-col overflow-hidden bg-sidebar text-foreground">
      <footer className="flex justify-center gap-[1.375rem] px-4 pt-2 sm:justify-end sm:px-7 sm:pt-3.5">
        {FOOTER_LINKS.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="inline-flex min-h-[2.75rem] items-center text-[0.8125rem] text-muted-foreground transition-colors duration-150 hover:text-foreground"
          >
            {label}
          </Link>
        ))}
      </footer>
      <main id="main-content" className="relative z-10 px-5 pt-[max(1.5rem,13dvh)]">
        <LoginForm callbackUrl={callbackUrl} error={firstParam(params.error)} />
      </main>
      <CampusTower className="pointer-events-none absolute bottom-0 left-1/2 h-[min(46dvh,max(27.5vw,40dvh))] w-auto max-w-none -translate-x-1/2 [@media(max-height:600px)]:hidden" />
    </div>
  )
}
