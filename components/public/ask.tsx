'use client'

import { useRouter } from 'next/navigation'
import { Send } from '@/components/icons'
import { useHydrationSafeField } from '@/lib/hydration-safe'

export function Ask({ questions, about }: { questions: readonly string[]; about: string }) {
  const router = useRouter()
  const { id, value, setValue } = useHydrationSafeField()
  const ask = (question: string) => {
    if (question) sessionStorage.setItem('prefilled-query', question)
    router.push('/')
  }
  return (
    <div role="group" aria-label="ask in chat">
      <form
        onSubmit={event => {
          event.preventDefault()
          ask(value.trim())
        }}
        className="flex items-center gap-2 rounded-[26px] bg-background p-2 pl-6 shadow-lift"
      >
        <input
          id={id}
          value={value}
          onChange={event => setValue(event.target.value)}
          aria-label={'ask about ' + about}
          placeholder={'ask about ' + about}
          autoComplete="off"
          enterKeyHint="send"
          className="h-12 min-w-0 flex-1 text-ellipsis bg-transparent text-[1.0625rem] font-light outline-none placeholder:text-muted-foreground"
        />
        <button
          type="submit"
          aria-label="ask"
          className="grid size-12 shrink-0 place-items-center rounded-[18px] bg-primary text-primary-foreground transition-colors duration-150 hover:bg-primary/90"
        >
          <Send size={20} aria-hidden />
        </button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {questions.map(question => (
          <button
            key={question}
            type="button"
            onClick={() => ask(question)}
            className="min-h-11 rounded-2xl bg-foreground/[.06] px-4 py-2.5 text-left leading-snug text-[.9375rem] text-muted-foreground transition-colors duration-150 hover:bg-foreground/[.1] hover:text-foreground"
          >
            {question}
          </button>
        ))}
      </div>
    </div>
  )
}
