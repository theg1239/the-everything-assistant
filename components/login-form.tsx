'use client'

import Link from 'next/link'
import { signIn } from 'next-auth/react'
import { Button } from '@/components/ui/button'

export function LoginForm() {
  return (
    <div className="w-full max-w-sm rounded-[20px] border border-border bg-card p-6 sm:p-8">
      <h1 className="text-[28px] font-semibold leading-[1.2] tracking-[-0.04em] text-foreground text-center mb-6">
        the everything assistant
      </h1>

      <div className="space-y-3">
        <Button
          onClick={() => signIn('google', { callbackUrl: '/' })}
          className="w-full min-h-[44px] rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/90 text-[15px] font-medium transition-colors duration-150"
        >
          <svg className="w-4 h-4 mr-2 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="currentColor"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="currentColor"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
              fill="currentColor"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          continue with google
        </Button>

        <Button
          asChild
          variant="outline"
          className="w-full min-h-[44px] rounded-[10px] border-border bg-transparent text-foreground hover:bg-secondary text-[15px] font-medium transition-colors duration-150"
        >
          <Link href="/?guest=1">try the assistant</Link>
        </Button>
      </div>

      <div className="mt-6 pt-5 border-t border-border flex flex-col items-center gap-3 text-[13px] text-muted-foreground">
        <Link
          href="/updates"
          className="inline-flex items-center justify-center min-h-[44px] px-3 text-muted-foreground hover:text-foreground transition-colors duration-150"
        >
          updates
        </Link>

        <p className="text-center leading-[1.45]">
          By continuing, you agree to the{' '}
          <Link
            href="/guidelines/terms"
            className="underline underline-offset-2 text-foreground/80 hover:text-foreground transition-colors duration-150"
          >
            terms of service
          </Link>{' '}
          and{' '}
          <Link
            href="/guidelines/privacy"
            className="underline underline-offset-2 text-foreground/80 hover:text-foreground transition-colors duration-150"
          >
            privacy policy
          </Link>
          .
        </p>
      </div>
    </div>
  )
}
