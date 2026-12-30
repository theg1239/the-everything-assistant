import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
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

/** Keeps return paths strictly on this origin and out of a /login redirect loop. */
function safeCallbackUrl(raw?: string): string {
  if (!raw) return '/'
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || /[\\\r\n\0]/.test(trimmed)) {
    return '/'
  }
  if (trimmed === '/login' || trimmed.startsWith('/login?') || trimmed.startsWith('/login/')) {
    return '/'
  }
  return trimmed
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const [session, params] = await Promise.all([auth(), searchParams])
  const callbackUrl = safeCallbackUrl(firstParam(params.callbackUrl))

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
