import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FeaturePage } from '@/components/public/feature-page'
import { MessWeekSchedule } from '@/components/public/mess-html'
import { indiaDay } from '@/lib/campus/time'
import { linkPreview } from '@/lib/link-preview'
import { getMessMenu, organizeMenuByMealType } from '@/lib/scrapers/mess-menu-scraper'
import { messAnswers } from '../mess-answers'
import { getMessBySlug } from '../messes'

export const dynamic = 'force-dynamic'

type Props = {
  params: Promise<{ mess: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { mess } = await params
  const info = getMessBySlug(mess)
  if (!info) return { title: 'mess menu not found' }
  return linkPreview('mess', {
    title: info.title,
    description: info.description,
    path: `/features/mess-menu/${info.slug}`,
  })
}

async function weekForHostel(
  hostel: 'mens' | 'ladies',
  mess: 'veg' | 'nonveg' | 'special',
  from: string
) {
  const { data } = await getMessMenu(hostel, mess, from)
  return Object.fromEntries(
    (data?.weekMenu ?? []).map(day => [day.date, organizeMenuByMealType(day.menu)])
  )
}

export default async function MessTypePage({ params }: Props) {
  const { mess } = await params
  const info = getMessBySlug(mess)
  if (!info) notFound()
  const today = indiaDay(new Date())
  const [mens, ladies] = await Promise.all([
    weekForHostel('mens', info.key, today),
    weekForHostel('ladies', info.key, today),
  ])
  return (
    <FeaturePage
      at="canteen"
      about="the food"
      guides={['hostel-fees', 'hostel-rules', 'fees']}
      path={`/features/mess-menu/${info.slug}`}
      title={info.heading}
      note={info.note}
      questions={[
        `what is for lunch in ${info.name} today`,
        `when is there paneer in ${info.name} this week`,
      ]}
      answers={messAnswers(info.slug)}
    >
      <MessWeekSchedule today={today} weeks={{ mens, ladies }} />
    </FeaturePage>
  )
}
