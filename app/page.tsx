import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { ChatInterface } from '@/components/chat-interface'
import { generateUUID } from '@/lib/utils'
import {
  loadPersonalHubState,
  syncHubSnapshotsBatch,
  refreshVTOPSnapshotAction,
  runHubToolAction,
} from '@/app/actions/hub'

interface HomeProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

export default async function Home({ searchParams }: HomeProps) {
  const [resolvedSearchParams, session] = await Promise.all([
    searchParams ?? Promise.resolve<Record<string, string | string[] | undefined>>({}),
    auth(),
  ])
  const guestMode = resolvedSearchParams?.guest === '1'
  if (!session?.user && !guestMode) {
    redirect('/login')
  }

  const initialChatId = generateUUID()
  const isAuthenticated = Boolean(session?.user)
  return (
    <main id="main-content" className="flex min-h-screen flex-col bg-transparent">
      <div className="flex flex-1 overflow-hidden">
        <div className="relative flex flex-1 flex-col overflow-hidden">
          <ChatInterface
            chatId={initialChatId}
            key={initialChatId}
            autoResume={false}
            hubActions={
              isAuthenticated
                ? {
                    refreshState: loadPersonalHubState,
                    syncBatch: syncHubSnapshotsBatch,
                    refreshVTOP: refreshVTOPSnapshotAction,
                    runTool: runHubToolAction,
                  }
                : undefined
            }
          />
        </div>
      </div>
    </main>
  )
}
