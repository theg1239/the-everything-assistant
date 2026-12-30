import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronRight } from '@/components/icons'
import { PublicShell } from '@/components/public-shell'

export const metadata: Metadata = {
  title: 'features',
  description:
    'VTOP integration, past papers search, mess menu, attendance, grades, timetable, and academic calendar.',
  openGraph: {
    title: 'features | the everything assistant',
    description:
      'VTOP integration, past papers search, mess menu, attendance, grades, timetable, and academic calendar.',
    url: 'https://www.everything-assistant.com/features',
    images: [{ url: '/og-image.jpg', width: 1200, height: 630, alt: 'the everything assistant' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'features | the everything assistant',
    description: 'VTOP integration, past papers search, mess menu, and campus tools.',
  },
  alternates: {
    canonical: 'https://www.everything-assistant.com/features',
  },
}

const FEATURES = [
  {
    title: 'past papers',
    description: 'search FAT, CAT, and quiz papers by course code or title',
    href: '/features/past-papers',
  },
  {
    title: 'vtop',
    description: 'attendance, marks, grades, timetable, and calendar',
    href: '/features/vtop',
  },
  {
    title: 'attendance',
    description: 'course attendance and 75% projections',
    href: '/features/vtop/attendance',
  },
  {
    title: 'grades',
    description: 'semester grades, marks, and CGPA',
    href: '/features/vtop/grades',
  },
  {
    title: 'timetable',
    description: 'class schedule, slots, and rooms',
    href: '/features/vtop/timetable',
  },
  {
    title: 'calendar',
    description: 'exam dates, holidays, and semester schedule',
    href: '/features/vtop/calendar',
  },
  {
    title: 'mess menu',
    description: 'daily meals by hostel and mess type',
    href: '/features/mess-menu',
  },
] as const

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  name: 'The Everything Assistant Features',
  description: 'Campus tools in The Everything Assistant',
  url: 'https://www.everything-assistant.com/features',
  numberOfItems: FEATURES.length,
  itemListElement: FEATURES.map((feature, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: feature.title,
    description: feature.description,
    url: `https://www.everything-assistant.com${feature.href}`,
  })),
}

export default function FeaturesPage() {
  return (
    <PublicShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <h1 className="mb-6 text-[1.75rem] font-semibold leading-[1.2] tracking-[-0.04em] text-foreground">
        features
      </h1>

      <div className="divide-y divide-border border-t border-b border-border">
        {FEATURES.map(feature => (
          <Link
            key={feature.href}
            href={feature.href}
            className="flex min-h-[68px] items-center justify-between gap-3 py-3 transition-colors duration-150 hover:bg-secondary/60 focus-visible:outline-offset-[-2px]"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[1rem] font-medium leading-[1.4] text-foreground">
                {feature.title}
              </span>
              <span className="mt-0.5 block text-[0.8125rem] leading-[1.45] text-muted-foreground">
                {feature.description}
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Link>
        ))}
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-primary px-5 text-[0.9375rem] font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary/90"
        >
          open chat
        </Link>

        <Link
          href="/updates"
          className="inline-flex min-h-[44px] items-center text-[0.875rem] text-muted-foreground transition-colors duration-150 hover:text-foreground"
        >
          updates
        </Link>
      </div>
    </PublicShell>
  )
}
