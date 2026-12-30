import { redirect } from 'next/navigation'
import { ChatInterface } from '@/components/chat-interface'
import { auth } from '@/lib/auth'
import { homeQuestions } from '@/lib/campus/questions'
import { readCampus } from '@/lib/campus/store'
import { generateUUID } from '@/lib/utils'

async function questions() {
  try {
    const id = (await auth())?.user?.id
    if (!id) return null
    const state = await readCampus(id)
    return state.linked ? homeQuestions(state, new Date()) : null
  } catch (error) {
    console.error('Home suggestions failed:', error)
    return null
  }
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ hub?: string; briefingAction?: string }>
}) {
  const params = await searchParams
  if (params.hub !== undefined || params.briefingAction !== undefined) redirect('/hub')
  const id = generateUUID()
  return <ChatInterface chatId={id} key={id} homeQuestions={questions()} />
}
