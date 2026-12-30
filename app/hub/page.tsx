import { redirect } from 'next/navigation'
import { StudyHub } from '@/components/hub/hub-shell'
import { openStudyHub } from './actions'

export default async function HubPage() {
  const result = await openStudyHub()
  if (!result.ok) {
    if (result.code === 'unauthorized') redirect('/login?callbackUrl=%2Fhub')
    return (
      <main className="mx-auto max-w-xl p-6">
        could not open your hub.{' '}
        <a className="text-primary" href="/hub">
          try again
        </a>
      </main>
    )
  }
  return <StudyHub initial={result.data} />
}
