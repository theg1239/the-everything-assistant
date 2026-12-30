import type { ReactNode } from 'react'
import { PublicShell, publicTitle } from '@/components/public-shell'
import { Ask } from './ask'

/** One feature: its name, the thing itself to use right here, and what to ask in chat. */
export function FeaturePage({
  title,
  note,
  questions,
  children,
}: {
  title: string
  note: string
  questions: readonly string[]
  children: ReactNode
}) {
  return (
    <PublicShell>
      <div className="grid items-start gap-x-16 gap-y-9 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="contents lg:sticky lg:top-10 lg:block lg:pt-6">
          <div>
            <h1 className={publicTitle}>{title}</h1>
            <p className="mt-5 max-w-[26rem] text-pretty text-[1.0625rem] leading-relaxed text-muted-foreground">
              {note}
            </p>
          </div>
          <div className="max-lg:order-1 lg:mt-9">
            <Ask questions={questions} />
          </div>
        </div>
        <section
          aria-label={title}
          className="min-w-0 rounded-[28px] bg-background p-5 shadow-lift sm:p-8"
        >
          {children}
        </section>
      </div>
    </PublicShell>
  )
}
