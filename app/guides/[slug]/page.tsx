import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { GuideArticle } from '@/components/public/guides/guide-article'
import { getGuide, GUIDES } from '@/lib/guides'
import { linkPreview } from '@/lib/link-preview'

interface GuidePageProps {
  params: Promise<{ slug: string }>
}

export function generateStaticParams() {
  return GUIDES.map(({ slug }) => ({ slug }))
}

export async function generateMetadata({ params }: GuidePageProps): Promise<Metadata> {
  const { slug } = await params
  const guide = getGuide(slug)

  if (!guide) {
    return { title: 'guide not found' }
  }

  return linkPreview(guide.picture, {
    title: guide.title,
    description: guide.description,
    path: `/guides/${guide.slug}`,
  })
}

export default async function GuidePage({ params }: GuidePageProps) {
  const { slug } = await params
  const guide = getGuide(slug)

  if (!guide) {
    notFound()
  }

  return <GuideArticle guide={guide} />
}
