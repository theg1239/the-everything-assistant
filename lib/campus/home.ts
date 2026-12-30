import 'server-only'
import { homeQuestions } from '@/lib/campus/questions'
import { readCampus } from '@/lib/campus/store'

export async function questionsFor(userId: string) {
  const state = await readCampus(userId)
  return state.linked ? homeQuestions(state, new Date()) : null
}
