import type { ReactNode } from 'react'

export type Answer = readonly [question: string, answer: ReactNode]

export function Answers({ of }: { of: readonly Answer[] }) {
  return (
    <dl className="grid gap-y-10 lg:pt-3">
      {of.map(([question, answer]) => (
        <div key={question}>
          <dt>
            <h2 className="text-balance text-[1.375rem] font-light leading-snug tracking-[-0.03em]">
              {question}
            </h2>
          </dt>
          <dd className="mt-3 max-w-[34rem] text-pretty leading-relaxed text-muted-foreground [&_a]:text-foreground [&_a]:underline [&_a]:decoration-muted-foreground/50 [&_a]:underline-offset-4 hover:[&_a]:decoration-foreground">
            {answer}
          </dd>
        </div>
      ))}
    </dl>
  )
}
