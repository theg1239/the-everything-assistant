const questions = [
  'how do CAT and FAT exams work?',
  'past papers for BCSE302L',
  "what's for lunch today?",
  'how does relative grading work?',
]

export function GuestSuggestions({ onQuestionClick }: { onQuestionClick: (text: string) => void }) {
  return (
    <div
      className="mx-auto flex w-full max-w-2xl flex-wrap justify-center gap-2 px-4"
      role="group"
      aria-label="suggested questions"
    >
      {questions.map((question, i) => (
        <button
          key={question}
          type="button"
          onClick={() => onQuestionClick(question)}
          style={{ animationDelay: 60 + i * 35 + 'ms' }}
          className="rise min-h-9 rounded-full border bg-background px-4 text-sm text-muted-foreground transition-colors duration-150 hover:border-muted-foreground/50 hover:bg-secondary hover:text-foreground max-md:min-h-11"
        >
          {question}
        </button>
      ))}
    </div>
  )
}
