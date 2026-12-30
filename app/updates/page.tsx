import type { Metadata } from 'next'
import Image from 'next/image'
import { listBroadcasts } from '@/lib/broadcast'
import { PublicShell } from '@/components/public-shell'

export const metadata: Metadata = {
  title: 'updates',
  description: 'Product updates for The Everything Assistant.',
}

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

export default async function UpdatesPage() {
  const broadcasts = await listBroadcasts().catch(error => {
    console.error('failed to fetch broadcasts', error)
    return []
  })

  return (
    <PublicShell>
      <h1 className="mb-6 text-[1.75rem] font-semibold leading-[1.2] tracking-[-0.04em] text-foreground">
        updates
      </h1>

      {broadcasts.length === 0 ? (
        <p className="border-t border-border py-6 text-[0.9375rem] text-muted-foreground">
          no updates yet.
        </p>
      ) : (
        <div className="divide-y divide-border border-t border-border">
          {broadcasts.map(broadcast => {
            const firstSlide = broadcast.slides[0]
            if (!firstSlide) return null

            const createdDate = new Date(broadcast.createdAt)

            return (
              <article key={broadcast.id} className="space-y-4 py-7">
                <div className="space-y-1">
                  <time
                    dateTime={createdDate.toISOString()}
                    className="block text-[0.8125rem] text-muted-foreground tabular-nums"
                  >
                    {dateFormatter.format(createdDate)}
                  </time>
                  <h2 className="text-[1.125rem] font-semibold leading-[1.4] text-foreground">
                    {firstSlide.title}
                  </h2>
                </div>

                {firstSlide.image && (
                  <div className="relative aspect-[2.5/1] w-full overflow-hidden rounded-[12px] bg-card">
                    <Image
                      src={firstSlide.image}
                      alt={firstSlide.title}
                      fill
                      sizes="(max-width: 680px) 100vw, 680px"
                      loading="lazy"
                      className="object-cover"
                    />
                  </div>
                )}

                <div className="space-y-3">
                  {broadcast.slides.map((slide, idx) => (
                    <p
                      key={idx}
                      className="text-[1rem] leading-[1.6] text-muted-foreground"
                    >
                      {slide.text}
                    </p>
                  ))}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </PublicShell>
  )
}
