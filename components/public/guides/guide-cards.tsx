import Link from 'next/link'
import { PlaceCard } from '@/components/public/scene'
import type { Guide } from '@/lib/guides'

export function GuideCards({ guides }: { guides: readonly Guide[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {guides.map(({ slug, h1, card, at }) => (
        <li key={slug}>
          <Link href={`/guides/${slug}`} prefetch={false} className="block h-full rounded-[26px]">
            <PlaceCard at={at}>
              <h3 className="text-balance text-[1.375rem] font-light leading-[1.15] tracking-[-0.03em]">
                {h1}
              </h3>
              <p className="mt-2 text-pretty text-[.9375rem] leading-snug text-muted-foreground">
                {card}
              </p>
            </PlaceCard>
          </Link>
        </li>
      ))}
    </ul>
  )
}
