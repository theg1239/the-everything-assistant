import { questionsForNow } from '@/lib/question-generator'

export function SuggestedQuestions({
  onQuestionClick,
}: {
  onQuestionClick: (question: string) => void
}) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-wrap justify-center gap-2 px-4">
      {questionsForNow().map((question, i) => (
        <button
          key={question}
          className="rise max-md:[&:nth-child(n+5)]:hidden min-h-9 rounded-full border px-4 text-sm text-muted-foreground transition-colors duration-150 hover:border-muted-foreground/50 hover:bg-secondary hover:text-foreground max-md:min-h-11"
          style={{ animationDelay: 60 + i * 35 + 'ms' }}
          onClick={() => onQuestionClick(question)}
        >
          {question}
        </button>
      ))}
    </div>
  )
}
