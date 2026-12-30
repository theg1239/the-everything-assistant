import type { Metadata } from 'next'
import Link from 'next/link'
import { doorButton } from '@/components/front-door'
import { CampusScene } from '@/components/hub/street'

export const metadata: Metadata = { title: 'page not found' }

export default function NotFound() {
  return (
    <div className="flex min-h-[100dvh] flex-col overflow-hidden bg-background text-foreground min-[761px]:bg-workspace">
      <main
        id="main-content"
        className="flex flex-1 flex-col items-center justify-center gap-8 px-5 py-10 text-center"
      >
        <h1 className="text-balance text-[clamp(2rem,7.75vw,3.75rem)] font-light leading-[1.15] tracking-[-0.03em]">
          there’s nothing here
        </h1>
        <Link
          href="/"
          className={`${doorButton} bg-primary text-primary-foreground hover:bg-primary/90`}
        >
          go home
        </Link>
      </main>
      <CampusScene missing="syllabi" />
    </div>
  )
}
