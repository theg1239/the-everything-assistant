'use client'

import { useRouter } from 'next/navigation'

/** Questions that open the chat with the words already typed. */
export function Ask({ questions }: { questions: readonly string[] }) {
  const router = useRouter()
  return (
    <div role="group" aria-label="ask in chat" className="flex flex-wrap gap-2">
      {questions.map(question => (
        <button
          key={question}
          type="button"
          onClick={() => {
            sessionStorage.setItem('prefilled-query', question)
            router.push('/')
          }}
          className="min-h-11 rounded-full border bg-background px-4 text-left text-[.9375rem] text-muted-foreground transition-colors duration-150 hover:border-muted-foreground/50 hover:text-foreground"
        >
          {question}
        </button>
      ))}
    </div>
  )
}
