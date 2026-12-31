import { Mess } from '@/components/hub/mess'
import { FeaturePage } from '@/components/public/feature-page'
import { indiaDay } from '@/lib/campus/time'
import { linkPreview } from '@/lib/link-preview'
import { messWeeks } from '@/lib/scrapers/mess-menu-scraper'
import { messAnswers } from './mess-answers'

export const dynamic = 'force-dynamic'

export const metadata = linkPreview('mess', {
  title: 'VIT Vellore mess menu today',
  description:
    'today’s breakfast, lunch, snacks and dinner for veg, non-veg and special messes across men’s and ladies hostels at VIT Vellore.',
  path: '/features/mess-menu',
})

export default async function MessMenuPage() {
  const now = new Date()
  const weeks = await messWeeks(indiaDay(now))
  return (
    <FeaturePage
      at="canteen"
      about="the food"
      guides={['hostel-fees', 'hostel-rules', 'fees']}
      path="/features/mess-menu"
      title="VIT Vellore mess menu"
      note="today and the week ahead, for every mess in the men’s and ladies hostels."
      questions={['what is for lunch today', 'when is there paneer this week']}
      answers={messAnswers()}
    >
      <div className="grid gap-6">
        <Mess ready={{ now: now.getTime(), weeks }} />
      </div>
    </FeaturePage>
  )
}
