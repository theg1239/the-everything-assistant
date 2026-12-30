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
  const initialChatId = generateUUID()
  return (
    <main id="main-content" className="flex min-h-screen flex-col bg-transparent">
      <div className="flex flex-1 overflow-hidden">
        <div className="relative flex flex-1 flex-col overflow-hidden">
          <ChatInterface chatId={initialChatId} key={initialChatId} />
        </div>
      </div>
    </main>
  )
}
