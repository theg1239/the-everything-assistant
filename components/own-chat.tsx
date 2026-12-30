'use client'

import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChatInterface } from '@/components/chat-interface'
import { ChatPending } from '@/components/chat-pending'
import { Page, PageBar } from '@/components/space'
import { useSidebar } from '@/contexts/sidebar-context'
import { chatQuery } from '@/lib/chat-query'
import { latestQuestions } from '@/lib/home-questions'
import { chatPath, openChat, useSpaceView } from '@/lib/stores/space-view'

function NewChat({ id }: { id: string }) {
  const [chatId] = useState(id)
  const [questions] = useState(latestQuestions)
  return <ChatInterface own chatId={chatId} homeQuestions={questions} />
}

function SavedChat({ id }: { id: string }) {
  const { chats } = useSidebar()
  const { data, isError, refetch } = useQuery(chatQuery(id))
  const gone = data === null
  useEffect(() => {
    if (gone) openChat('/')
  }, [gone])
  if (isError && !data)
    return (
      <Page>
        <PageBar title="chat" onNewChat={() => openChat('/')} />
        <p className="m-auto p-6 text-center">
          couldn’t open this chat.{' '}
          <button className="min-h-11 text-primary" onClick={() => void refetch()}>
            try again
          </button>
        </p>
      </Page>
    )
  if (!data) return <ChatPending />
  return (
    <ChatInterface
      own
      chatId={id}
      initialMessages={data.messages}
      hasEarlierMessages={data.hasMore}
      chatTitle={chats.find(chat => chat.path === chatPath(id))?.title ?? data.title}
    />
  )
}

function View({ id, fresh }: { id: string; fresh: boolean }) {
  const [started] = useState(fresh)
  return started ? <NewChat id={id} /> : <SavedChat id={id} />
}

export function OwnChat({ path }: { path: string }) {
  const home = useSpaceView(view => view.home)
  const kept = useSpaceView(view => view.kept)
  const fresh = path === '/'
  const id = fresh ? home : decodeURIComponent(path.slice('/chat/'.length))
  return <View key={kept?.id === id ? kept.key : id} id={id} fresh={fresh} />
}
