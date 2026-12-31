import { site } from '@/lib/link-preview'

type Page = readonly [name: string, path: string]

export function StructuredData({ of }: { of: Record<string, unknown> }) {
  const json = JSON.stringify({ '@context': 'https://schema.org', ...of }).replaceAll(
    '<',
    '\\u003c'
  )
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />
}

export function Breadcrumbs({ pages }: { pages: readonly Page[] }) {
  return (
    <StructuredData
      of={{
        '@type': 'BreadcrumbList',
        itemListElement: pages.map(([name, path], i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name,
          item: site + path,
        })),
      }}
    />
  )
}
