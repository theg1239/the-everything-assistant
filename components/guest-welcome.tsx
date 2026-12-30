const questions = [
  'how do CAT and FAT exams work?',
  'where can I find past papers for BCSE302L?',
  "what's for lunch today?",
  'how does relative grading work?',
]

export function GuestSuggestions({ onQuestionClick }: { onQuestionClick: (text: string) => void }) {
  return (
    <div
      className="flex flex-col items-start w-fit max-w-full px-4"
      role="group"
      aria-label="Suggested questions"
    >
      {questions.map(question => (
        <button
          key={question}
          type="button"
          onClick={() => onQuestionClick(question)}
          className="min-h-11 text-left text-sm text-muted-foreground hover:text-foreground hover:underline underline-offset-4"
        >
          {question}
        </button>
      ))}
    </div>
  )
}
