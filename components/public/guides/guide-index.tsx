import Link from 'next/link'
import { PublicShell, publicTitle } from '@/components/public-shell'
import { Breadcrumbs, StructuredData } from '@/components/public/structured-data'
import { GUIDES, GUIDES_INDEX_META } from '@/lib/guides'
import { site } from '@/lib/link-preview'

export function GuideIndex() {
  return (
    <PublicShell>
      <Breadcrumbs pages={[['guides', '/guides']]} />
      <StructuredData
        of={{
          '@type': 'ItemList',
          name: GUIDES_INDEX_META.h1,
          description: GUIDES_INDEX_META.description,
          url: `${site}/guides`,
          numberOfItems: GUIDES.length,
          itemListElement: GUIDES.map((guide, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: guide.h1,
            description: guide.summary,
            url: `${site}/guides/${guide.slug}`,
          })),
        }}
      />

      <div className="mx-auto max-w-[48rem]">
        <h1 className={publicTitle}>{GUIDES_INDEX_META.h1}</h1>

        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:mt-14">
          {GUIDES.map(guide => (
            <li key={guide.slug}>
              <Link
                href={`/guides/${guide.slug}`}
                className="flex h-full flex-col justify-between gap-3 rounded-[24px] bg-background p-6 shadow-lift transition-colors duration-150 hover:bg-popover"
              >
                <h2 className="text-balance text-[1.25rem] font-light leading-snug tracking-[-0.025em] text-foreground">
                  {guide.h1}
                </h2>
                <p className="text-pretty text-[0.9375rem] leading-relaxed text-muted-foreground">
                  {guide.summary}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </PublicShell>
  )
}
