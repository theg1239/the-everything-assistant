const starters = {
  public: ['where is SJT?', 'how does binary search work?', 'find the BCSE302L syllabus', 'what is FFCS?', 'show today’s lunch for the men’s veg mess', 'help me plan revision for CAT 1'],
  personal: ['what’s my next class?', 'check my attendance', 'show my upcoming exams'],
}

export function getRandomQuestions(count = 6, isFirstMessage = true): string[] {
  const pool = isFirstMessage ? [...starters.public] : [...starters.public, ...starters.personal]
  const questions: string[] = []
  while (pool.length && questions.length < count) {
    questions.push(...pool.splice(Math.floor(Math.random() * pool.length), 1))
  }
  return questions
}
