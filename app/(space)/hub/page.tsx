import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { StudyHub } from '@/components/hub/hub-shell'
import { PagePending } from '@/components/page-pending'
import { Page, PageBar } from '@/components/space'
import { openStudyHub } from '@/app/hub/actions'

export const metadata = { robots: { index: false } }

async function Hub() {
  const result = await openStudyHub()
  if (!result.ok) {
    if (result.code === 'unauthorized') redirect('/login?callbackUrl=%2Fhub')
    return (
      <Page>
        <PageBar title="study hub" />
        <p className="m-auto p-6 text-center">
          could not open your hub.{' '}
          <a className="text-primary" href="/hub">
            try again
          </a>
        </p>
      </Page>
    )
  }
  return <StudyHub initial={result.data} />
}

export default function HubPage() {
  return (
    <Suspense fallback={<PagePending title="study hub" />}>
      <Hub />
    </Suspense>
  )
}
