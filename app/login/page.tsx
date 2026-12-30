import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { LoginForm } from '@/components/login-form'

export const metadata: Metadata = {
  title: 'sign in',
  description: 'Sign in to The Everything Assistant.',
}

export default async function LoginPage() {
  const session = await auth()

  if (session?.user) {
    redirect('/')
  }

  return (
    <main
      id="main-content"
      className="min-h-[100dvh] bg-background text-foreground flex items-center justify-center px-5 py-8"
    >
      <LoginForm />
    </main>
  )
}
