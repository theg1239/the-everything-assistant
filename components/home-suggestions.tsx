import { Suspense, use, useState } from 'react'
import { Suggestions } from '@/components/suggestions'
import { openQuestions } from '@/lib/suggestions'

type Props = { questions?: Promise<string[] | null>; onPick: (text: string) => void }

function Ready({ questions, onPick }: Props) {
  const [open] = useState(() => openQuestions(new Date()))
  return <Suggestions items={(questions && use(questions)) ?? open} onPick={onPick} />
}

/** The composer does not wait for these. Their space is held, so nothing moves when they arrive. */
export function HomeSuggestions(props: Props) {
  return (
    <div className="home-suggestions">
      <Suspense>
        <Ready {...props} />
      </Suspense>
    </div>
  )
}
