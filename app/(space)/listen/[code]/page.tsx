import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Invite } from '@/components/music/invite'
import { Page, PageBar } from '@/components/space'
import { auth } from '@/lib/auth'
import { CODE } from '@/lib/listen/room'
import { getRoom } from '@/lib/listen/rooms'

export const metadata: Metadata = { title: 'listen together', robots: { index: false } }

export default async function ListenPage({ params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toUpperCase()
  if (!(await auth())) redirect('/login?callbackUrl=' + encodeURIComponent('/listen/' + code))
  const room = CODE.test(code) ? await getRoom(code)?.peek() : null
  return (
    <Page>
      <PageBar />
      <Invite code={code} room={room ?? null} />
    </Page>
  )
}
