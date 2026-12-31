import Link from 'next/link'
import { linkPreview, site } from '@/lib/link-preview'
import { PublicShell } from '@/components/public-shell'
import { Ask } from '@/components/public/ask'
import { GuideCards } from '@/components/public/guides/guide-cards'
import { StructuredData } from '@/components/public/structured-data'
import { Tiles } from '@/components/public/tiles'
import { GUIDES } from '@/lib/guides'

export const dynamic = 'force-dynamic'

export const metadata = linkPreview('home', {
  title: 'VIT student tools',
  description:
    'free student tools for VIT Vellore: past papers, hostel mess menus, VTOP attendance, grades, timetable and academic calendar.',
  path: '/features',
})

const FEATURES = [
  ['past papers', '/features/past-papers'],
  ['mess menu', '/features/mess-menu'],
  ['academic calendar', '/features/vtop/calendar'],
  ['attendance', '/features/vtop/attendance'],
  ['grades', '/features/vtop/grades'],
  ['timetable', '/features/vtop/timetable'],
  ['VTOP in chat', '/features/vtop'],
] as const

const itemList = {
  '@type': 'ItemList',
  name: 'student tools for VIT Vellore',
  url: `${site}/features`,
  numberOfItems: FEATURES.length,
  itemListElement: FEATURES.map(([name, href], index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name,
    url: `${site}${href}`,
  })),
}

export default async function FeaturesPage() {
  return (
    <PublicShell
      at="gate"
      title="student tools for VIT Vellore"
      hero={
        <div className="mt-7 max-w-[34rem]">
          <Ask about="anything on campus" questions={['what is for dinner', 'when is CAT 1']} />
        </div>
      }
    >
      <StructuredData of={itemList} />
      <Tiles now={new Date()} />
      <section aria-labelledby="guides" className="mt-20">
        <h2 id="guides" className="mb-5 text-[1.75rem] font-light tracking-[-0.035em]">
          guides
        </h2>
        <GuideCards guides={GUIDES.slice(0, 6)} />
        <Link
          href="/guides"
          className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-foreground/[.06] px-4 transition-colors duration-150 hover:bg-foreground/[.1]"
        >
          all {GUIDES.length} guides
        </Link>
      </section>
    </PublicShell>
  )
}
