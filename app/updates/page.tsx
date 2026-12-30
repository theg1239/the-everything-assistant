import type { Metadata } from 'next'
import { listBroadcasts } from '@/lib/broadcast'
import { format } from 'date-fns'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowLeft } from 'lucide-react'

export const metadata: Metadata = {
  title: 'updates',
  description: 'Product updates for The Everything Assistant.',
}

export default async function UpdatesPage() {
  const broadcasts = await listBroadcasts().catch(error => {
    console.error('failed to fetch broadcasts', error)
    return []
  })

  return (
    <main
      id="main-content"
      className="min-h-screen bg-background text-foreground overflow-y-auto"
      data-allow-touch-scroll
    >
      <div className="max-w-[820px] mx-auto px-5 sm:px-6 py-8 sm:py-16 pb-24">
        <header className="mb-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2 min-h-[44px] -ml-2 px-2 text-[14px] text-muted-foreground hover:text-foreground transition-colors duration-150"
          >
            <ArrowLeft className="w-4 h-4" />
            chat
          </Link>
          <h1 className="mt-2 text-[28px] font-semibold leading-[1.2] tracking-[-0.04em]">
            updates
          </h1>
        </header>

        {broadcasts.length === 0 ? (
          <p className="text-[15px] text-muted-foreground py-8 border-t border-border">
            No updates yet.
          </p>
        ) : (
          <div className="divide-y divide-border border-t border-border">
            {broadcasts.map(broadcast => {
              const firstSlide = broadcast.slides[0]
              if (!firstSlide) return null

              const createdDate = new Date(broadcast.createdAt)

              return (
                <article key={broadcast.id} className="py-8 space-y-4">
                  <div className="space-y-1">
                    <time
                      dateTime={createdDate.toISOString()}
                      className="block text-[13px] text-muted-foreground tabular-nums"
                    >
                      {format(createdDate, 'MMM d, yyyy')}
                    </time>
                    <h2 className="text-[18px] font-semibold leading-[1.4] text-foreground">
                      {firstSlide.title}
                    </h2>
                  </div>

                  {firstSlide.image && (
                    <div className="relative aspect-[2.5/1] w-full overflow-hidden rounded-[10px] border border-border bg-secondary">
                      <Image
                        src={firstSlide.image}
                        alt={firstSlide.title}
                        fill
                        sizes="(max-width: 820px) 100vw, 820px"
                        loading="lazy"
                        className="object-cover"
                      />
                    </div>
                  )}

                  <div className="space-y-3">
                    {broadcast.slides.map((slide, idx) => (
                      <p
                        key={idx}
                        className="text-[15px] leading-[1.45] text-muted-foreground"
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
      </div>
    </main>
  )
}
