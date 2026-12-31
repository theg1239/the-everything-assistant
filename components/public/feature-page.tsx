import type { ReactNode } from 'react'
import { PublicShell } from '@/components/public-shell'
import { getGuide } from '@/lib/guides'
import { Answers, type Answer } from './answers'
import { Ask } from './ask'
import { GuideCards } from './guides/guide-cards'
import type { Place } from './scene'
import { Breadcrumbs } from './structured-data'

export function FeaturePage({
  at,
  title,
  note,
  about,
  questions,
  path,
  answers,
  guides,
  children,
}: {
  at: Place
  title: string
  note: string
  about: string
  questions: readonly string[]
  path: string
  answers?: readonly Answer[]
  guides: readonly string[]
  children: ReactNode
}) {
  return (
    <PublicShell at={at} title={title} note={note}>
      <Breadcrumbs
        pages={[
          ['features', '/features'],
          [title, path],
        ]}
      />
      <div
        className={
          'grid items-start gap-x-16 gap-y-12 ' +
          (answers ? 'lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]' : 'max-w-[46rem]')
        }
      >
        <div className="grid min-w-0 gap-6 lg:gap-8">
          <section
            aria-label={title}
            className="min-w-0 rounded-[28px] bg-background p-5 shadow-lift sm:p-8"
          >
            {children}
          </section>
          <Ask about={about} questions={questions} />
        </div>
        {answers && <Answers of={answers} />}
      </div>
      <section aria-labelledby="guides" className="mt-20">
        <h2 id="guides" className="mb-5 text-[1.75rem] font-light tracking-[-0.035em]">
          guides
        </h2>
        <GuideCards guides={guides.flatMap(slug => getGuide(slug) ?? [])} />
      </section>
    </PublicShell>
  )
}
