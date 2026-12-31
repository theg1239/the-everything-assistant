import { linkPreview, site } from '@/lib/link-preview'
import { PublicShell, publicTitle } from '@/components/public-shell'
import { StructuredData } from '@/components/public/structured-data'
import { Tiles } from '@/components/public/tiles'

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
    <PublicShell>
      <StructuredData of={itemList} />
      <h1 className={publicTitle + ' mb-10 max-w-[18ch] lg:mb-14'}>
        student tools for VIT Vellore
      </h1>
      <Tiles now={new Date()} />
    </PublicShell>
  )
}
