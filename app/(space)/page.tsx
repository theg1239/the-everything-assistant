import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ChatInterface } from '@/components/chat-interface'
import { StructuredData } from '@/components/public/structured-data'
import { auth } from '@/lib/auth'
import { shownSettings } from '@/lib/settings'
import { questionsFor } from '@/lib/campus/home'
import { linkPreview, site } from '@/lib/link-preview'
import { generateUUID } from '@/lib/utils'

const HOME_TITLE = 'the everything assistant, AI chatbot for VIT students'
const HOME_DESCRIPTION =
  'free AI assistant for VIT Vellore students. ask about VTOP attendance, marks, grades, timetable, mess menus and past papers.'

export const metadata: Metadata = {
  ...linkPreview('home', {
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    path: '',
  }),
  title: { absolute: HOME_TITLE },
}

const homeJsonLd = {
  '@graph': [
    {
      '@type': 'WebSite',
      name: 'the everything assistant',
      alternateName: 'everything assistant',
      url: site,
    },
    {
      '@type': 'Organization',
      name: 'the everything assistant',
      url: site,
      logo: `${site}/icons/icon-512.png`,
    },
  ],
}

async function questions() {
  try {
    return await questionsFor((await auth())?.user?.id)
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
  if (!(await shownSettings()).features.guests && !(await auth())?.user) redirect('/login')
  const id = generateUUID()
  return (
    <>
      <StructuredData of={homeJsonLd} />
      <ChatInterface chatId={id} key={id} homeQuestions={questions()} />
    </>
  )
}
