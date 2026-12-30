import { starters } from './prompts'

export function getRandomQuestions(count = 6, isFirstMessage = true): string[] {
  const pool = isFirstMessage ? [...starters.public] : [...starters.public, ...starters.personal]
  const questions: string[] = []
  while (pool.length && questions.length < count) {
    questions.push(...pool.splice(Math.floor(Math.random() * pool.length), 1))
  }
  return questions
}
