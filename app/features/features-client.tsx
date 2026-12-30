'use client'

import Link from 'next/link'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface FeatureItem {
  title: string
  description: string
  href: string
}

const FEATURES: readonly FeatureItem[] = [
  {
    title: 'past papers',
    description: 'Search FAT, CAT, and quiz papers by course code or title',
    href: '/features/past-papers',
  },
  {
    title: 'vtop',
    description: 'Attendance, marks, grades, timetable, and calendar',
    href: '/features/vtop',
  },
  {
    title: 'attendance',
    description: 'Course attendance and 75% projections',
    href: '/features/vtop/attendance',
  },
  {
    title: 'grades',
    description: 'Semester grades, marks, and CGPA',
    href: '/features/vtop/grades',
  },
  {
    title: 'timetable',
    description: 'Class schedule, slots, and rooms',
    href: '/features/vtop/timetable',
  },
  {
    title: 'calendar',
    description: 'Exam dates, holidays, and semester schedule',
    href: '/features/vtop/calendar',
  },
  {
    title: 'mess menu',
    description: 'Daily meals by hostel and mess type',
    href: '/features/mess-menu',
  },
]

export default function FeaturesClient() {
  return (
    <div
      className="min-h-[100dvh] bg-background text-foreground overflow-y-auto"
      data-allow-touch-scroll
    >
      <main id="main-content" className="max-w-[820px] mx-auto px-5 sm:px-6 py-8 sm:py-16 pb-24">
        <header className="mb-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2 min-h-[44px] -ml-2 px-2 text-[14px] text-muted-foreground hover:text-foreground transition-colors duration-150"
          >
            <ArrowLeft className="w-4 h-4" />
            chat
          </Link>
          <h1 className="mt-2 text-[28px] font-semibold leading-[1.2] tracking-[-0.04em]">
            features
          </h1>
        </header>

        <div className="divide-y divide-border border-t border-b border-border">
          {FEATURES.map(feature => (
            <Link
              key={feature.href}
              href={feature.href}
              className="group flex items-center justify-between gap-4 min-h-[56px] py-3.5 hover:bg-secondary/50 transition-colors duration-150"
            >
              <div className="min-w-0">
                <div className="text-[15px] font-medium leading-[1.45] text-foreground">
                  {feature.title}
                </div>
                <div className="text-[13px] leading-[1.45] text-muted-foreground">
                  {feature.description}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
            </Link>
          ))}
        </div>

        <div className="mt-8 flex items-center justify-between gap-4">
          <Button
            asChild
            className="min-h-[44px] px-5 rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/90 text-[15px] font-medium"
          >
            <Link href="/">open chat</Link>
          </Button>

          <div className="flex items-center gap-4 text-[13px] text-muted-foreground">
            <Link
              href="/updates"
              className="inline-flex items-center min-h-[44px] hover:text-foreground transition-colors duration-150"
            >
              updates
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center min-h-[44px] hover:text-foreground transition-colors duration-150"
            >
              sign in
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
