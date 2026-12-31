import { Suspense, use } from 'react'
import { Suggestions } from '@/components/suggestions'
import { openQuestions } from '@/lib/suggestions'

type Props = { questions?: Promise<string[] | null>; onPick: (text: string) => void }

function Ready({ questions, onPick }: Props) {
  return <Suggestions items={(questions && use(questions)) ?? openQuestions} onPick={onPick} />
}

export function HomeSuggestions(props: Props) {
  return (
    <div className="home-suggestions">
      <Suspense>
        <Ready {...props} />
      </Suspense>
    </div>
  )
}
