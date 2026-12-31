import { GuideIndex } from '@/components/public/guides/guide-index'
import { GUIDES_INDEX_META } from '@/lib/guides'
import { linkPreview } from '@/lib/link-preview'

export const metadata = linkPreview('home', {
  title: GUIDES_INDEX_META.title,
  description: GUIDES_INDEX_META.description,
  path: '/guides',
})

export default function GuidesPage() {
  return <GuideIndex />
}
