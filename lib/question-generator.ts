const questions = [
  'where is SJT?',
  'what’s my next class?',
  'how does binary search work?',
  'find the BCSE302L syllabus',
  'check my attendance',
  'show today’s lunch for the men’s veg mess',
  'what is FFCS?',
  'show my upcoming exams',
  'help me plan revision for CAT 1',
]

/** Six questions that turn over every hour, the same on the server and in the browser. */
export function questionsForNow(count = 6): string[] {
  const start = Math.floor(Date.now() / 3_600_000) * 4
  return Array.from({ length: count }, (_, i) => questions[(start + i) % questions.length]!)
}
