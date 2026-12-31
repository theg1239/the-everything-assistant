import { linkPreview } from '@/lib/link-preview'
import { FeaturePage } from '@/components/public/feature-page'
import { Mess } from '@/components/hub/mess'
import { indiaDay } from '@/lib/campus/time'
import { messWeeks } from '@/lib/scrapers/mess-menu-scraper'

export const dynamic = 'force-dynamic'

export const metadata = linkPreview('mess', {
  title: 'mess menu',
  description: 'breakfast, lunch, snacks and dinner, by hostel and mess.',
  path: '/features/mess-menu',
})

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Mess Menu',
  applicationCategory: 'LifestyleApplication',
  operatingSystem: 'Web',
  description: 'Check daily breakfast, lunch, snacks, and dinner menus by hostel and mess type.',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
}

export default async function MessMenuPage() {
  const now = new Date()
  const weeks = await messWeeks(indiaDay(now))
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <FeaturePage
        path="/features/mess-menu"
        title="mess menu"
        note="today and the week ahead, for every mess."
        questions={['what is for lunch today', 'when is there paneer this week']}
      >
        <div className="grid gap-6">
          <Mess ready={{ now: now.getTime(), weeks }} />
        </div>
      </FeaturePage>
    </>
  )
}
