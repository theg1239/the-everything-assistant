import { PublicShell } from '@/components/public-shell'
import { Ask } from '@/components/public/ask'
import { GuideCards } from '@/components/public/guides/guide-cards'
import { Breadcrumbs, StructuredData } from '@/components/public/structured-data'
import { GUIDE_TOPICS, GUIDES, GUIDES_INDEX_META } from '@/lib/guides'
import { linkPreview, site } from '@/lib/link-preview'

const { title, h1, description } = GUIDES_INDEX_META

export const metadata = linkPreview('home', { title, description, path: '/guides' })

const itemList = {
  '@type': 'ItemList',
  name: h1,
  description,
  url: `${site}/guides`,
  numberOfItems: GUIDES.length,
  itemListElement: GUIDES.map((guide, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: guide.h1,
    description: guide.summary,
    url: `${site}/guides/${guide.slug}`,
  })),
}

export default function GuidesPage() {
  return (
    <PublicShell at="mb" title={h1} note="marks, exams, fees, hostels and campus life.">
      <Breadcrumbs pages={[['guides', '/guides']]} />
      <StructuredData of={itemList} />
      <div className="grid gap-16">
        {Object.entries(GUIDE_TOPICS).map(([topic, name]) => (
          <section key={topic} aria-labelledby={topic}>
            <h2 id={topic} className="mb-5 text-[1.75rem] font-light tracking-[-0.035em]">
              {name}
            </h2>
            <GuideCards guides={GUIDES.filter(guide => guide.topic === topic)} />
          </section>
        ))}
      </div>
      <div className="mt-16 max-w-[44rem]">
        <Ask about="anything on campus" questions={['what is relative grading', 'when is CAT 1']} />
      </div>
    </PublicShell>
  )
}
