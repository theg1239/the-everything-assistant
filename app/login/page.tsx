import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { safeReturnPath } from '@/lib/safe-return-path'
import { LoginForm } from '@/components/login-form'

export const metadata: Metadata = {
  title: 'sign in',
  description: 'Sign in to The Everything Assistant.',
}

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
    <main
      id="main-content"
      className="flex min-h-[100dvh] items-center justify-center bg-background px-4 py-6 text-foreground"
    >
      <LoginForm callbackUrl={callbackUrl} error={firstParam(params.error)} />
    </main>
  )
}
