import { auth } from '@/lib/auth'
import { ChatInterface } from '@/components/chat-interface'
import { generateUUID } from '@/lib/utils'
import {
  loadPersonalHubState,
  syncHubSnapshotsBatch,
  refreshVTOPSnapshotAction,
  runHubToolAction,
} from '@/app/actions/hub'

export default async function Home() {
  const session = await auth()

  const initialChatId = generateUUID()
  const isAuthenticated = Boolean(session?.user)
  return (
    <main id="main-content" className="flex min-h-screen flex-col bg-transparent">
      <div className="flex flex-1 overflow-hidden">
        <div className="relative flex flex-1 flex-col overflow-hidden">
          <ChatInterface
            chatId={initialChatId}
            key={initialChatId}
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
