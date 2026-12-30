import { redirect } from 'next/navigation'
import { ChatInterface } from '@/components/chat-interface'
import { auth } from '@/lib/auth'
import { featureOn } from '@/lib/settings'
import { questionsFor } from '@/lib/campus/home'
import { generateUUID } from '@/lib/utils'

async function questions() {
  try {
    const id = (await auth())?.user?.id
    return id ? await questionsFor(id) : null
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
  if (!(await featureOn('guests')) && !(await auth())?.user) redirect('/login')
  const id = generateUUID()
  return <ChatInterface chatId={id} key={id} homeQuestions={questions()} />
}
