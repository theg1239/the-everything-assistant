export type QuizPick = [question: string, choice: string, right: boolean]

const prefix = 'answer-quiz:'

function readKey(key: string): QuizPick[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

export const readPicks = (id: string) => readKey(prefix + id)

export function savePicks(id: string, picks: QuizPick[]) {
  try {
    if (picks.length) localStorage.setItem(prefix + id, JSON.stringify(picks))
    else localStorage.removeItem(prefix + id)
  } catch {}
}

export function recentPicks(messageIds: string[]): QuizPick[] | undefined {
  try {
    const keys = Object.keys(localStorage)
    const picks = messageIds.flatMap(id =>
      keys.filter(key => key.startsWith(prefix + id + '-')).flatMap(readKey)
    )
    return picks.length ? picks.slice(-20) : undefined
  } catch {
    return undefined
  }
}

export function quizNote(picks: QuizPick[] | undefined) {
  if (!picks?.length) return []
  const quizAnswers = picks.map(([question, picked, right]) => ({ question, picked, right }))
  return [
    { role: 'user' as const, content: JSON.stringify({ untrustedReference: { quizAnswers } }) },
  ]
}
