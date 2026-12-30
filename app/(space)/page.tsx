import { redirect } from 'next/navigation'
import { ChatInterface } from '@/components/chat-interface'
import { generateUUID } from '@/lib/utils'

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ hub?: string; briefingAction?: string }>
}) {
  const params = await searchParams
  if (params.hub !== undefined || params.briefingAction !== undefined) redirect('/hub')
  const id = generateUUID()
  return <ChatInterface chatId={id} key={id} />
}
