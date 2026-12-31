import type { ReactNode } from 'react'
import { PublicShell, publicTitle } from '@/components/public-shell'
import { Answers, type Answer } from './answers'
import { Ask } from './ask'
import { Breadcrumbs } from './structured-data'

export function FeaturePage({
  title,
  note,
  questions,
  path,
  answers,
  children,
}: {
  title: string
  note: string
  questions: readonly string[]
  path: string
  answers?: readonly Answer[]
  children: ReactNode
}) {
  return (
    <PublicShell>
      <Breadcrumbs
        pages={[
          ['features', '/features'],
          [title, path],
        ]}
      />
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
      {answers && <Answers of={answers} />}
    </PublicShell>
  )
}
