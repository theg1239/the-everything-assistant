import { linkPreview } from '@/lib/link-preview'
import Image from 'next/image'
import { listBroadcasts } from '@/lib/broadcast'
import { PublicShell, publicTitle } from '@/components/public-shell'

export const metadata = linkPreview('home', {
  title: 'updates',
  description: 'what is new in the everything assistant.',
  path: '/updates',
})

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
      <h1 className={publicTitle}>updates</h1>

      {broadcasts.length === 0 ? (
        <p className="mt-10 text-muted-foreground">no updates yet.</p>
      ) : (
        <div className="mt-14 grid gap-16">
          {broadcasts.map(broadcast => {
            const firstSlide = broadcast.slides[0]
            if (!firstSlide) return null

            // The stock paintings that older posts name are gone.
            const picture = firstSlide.image?.startsWith('/onboarding-artwork/')
              ? null
              : firstSlide.image
            const createdDate = new Date(broadcast.createdAt)

            return (
              <article
                key={broadcast.id}
                className="grid gap-x-12 gap-y-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
              >
                <div className="space-y-1">
                  <time
                    dateTime={createdDate.toISOString()}
                    className="block text-[0.8125rem] text-muted-foreground tabular-nums"
                  >
                    {dateFormatter.format(createdDate)}
                  </time>
                  <h2 className="text-pretty text-2xl font-light leading-snug tracking-[-0.03em]">
                    {firstSlide.title}
                  </h2>
                </div>

                <div className="grid max-w-[42rem] gap-5">
                  {picture && (
                    <div className="relative aspect-[2.5/1] w-full overflow-hidden rounded-[22px] bg-background">
                      <Image
                        src={picture}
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
                      <p key={idx} className="text-[1rem] leading-[1.6] text-muted-foreground">
                        {slide.text}
                      </p>
                    ))}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </PublicShell>
  )
}
