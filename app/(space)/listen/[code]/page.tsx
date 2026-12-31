import type { Metadata } from 'next'
import { Invite } from '@/components/music/invite'
import { Page, PageBar } from '@/components/space'
import { auth } from '@/lib/auth'
import { invitation, linkPreview } from '@/lib/link-preview'
import { CODE } from '@/lib/listen/room'
import { getRoom } from '@/lib/listen/rooms'

export const metadata: Metadata = {
  ...linkPreview('listen', invitation),
  robots: { index: false },
}

export default async function ListenPage({ params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toUpperCase()
  const [session, room] = await Promise.all([
    auth(),
    CODE.test(code) ? getRoom(code)?.peek() : null,
  ])
  const shown = room && !session ? { ...room, people: [] } : room
  return (
    <Page>
      <PageBar />
      <Invite code={code} room={shown ?? null} signedIn={!!session} />
    </Page>
  )
}
