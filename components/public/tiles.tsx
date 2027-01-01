import Link from 'next/link'
import { Suspense, type ReactNode } from 'react'
import { indiaDay, mealAt } from '@/lib/campus/time'
import { messWeeks } from '@/lib/scrapers/mess-menu-scraper'
import { nextExam } from './semester'

function Tile({
  title,
  href,
  wide,
  children,
}: {
  title: string
  href: string
  wide?: boolean
  children: ReactNode
}) {
  return (
    <Link
      href={href}
      className={
        'group flex min-h-[17rem] flex-col justify-between gap-8 overflow-hidden rounded-[28px] bg-background p-6 shadow-lift transition-colors duration-150 hover:bg-popover sm:p-7 ' +
        (wide ? 'lg:col-span-3' : 'lg:col-span-2')
      }
    >
      <h2 className="text-xl">{title}</h2>
      {children}
    </Link>
  )
}

const figure = 'text-[4.5rem] font-light leading-[.85] tracking-[-0.06em] tabular-nums'

async function NextMeal({ now }: { now: Date }) {
  const day = indiaDay(now)
  const meal = mealAt(now.getTime())
  const week = Object.values(await messWeeks(day)).find(days => days[day])
  const dishes = week?.[day]?.[meal]?.slice(0, 7)
  return (
    <div>
      <p className="mb-1.5 text-primary">{dishes?.length ? meal : 'every meal, every mess'}</p>
      <p className="line-clamp-3 max-w-[30rem] text-pretty text-[1.375rem] font-light leading-snug">
        {dishes?.length ? dishes.join(', ').toLowerCase() : 'breakfast, lunch, snacks, dinner'}
      </p>
    </div>
  )
}

function Papers() {
  return (
    <div aria-hidden className="-mb-20 flex justify-center">
      {['CAT 1', 'CAT 2', 'FAT'].map((exam, i) => (
        <div
          key={exam}
          style={{
            rotate: (i - 1) * 7 + 'deg',
            translate: `${(1 - i) * 11}% ${i === 1 ? 0 : 10}px`,
          }}
          className={
            'h-52 w-[36%] max-w-40 shrink-0 rounded-md border bg-popover p-4 shadow-lift transition-transform duration-300 group-hover:-translate-y-2 motion-reduce:transition-none ' +
            (i === 1 ? 'z-10' : '')
          }
        >
          <span className="text-sm font-medium">{exam}</span>
          {[80, 100, 92, 60, 100, 84].map((width, line) => (
            <span
              key={line}
              style={{ width: width + '%' }}
              className="mt-3 block h-1 rounded-full bg-edge"
            />
          ))}
        </div>
      ))}
    </div>
  )
}

const taken = new Set([0, 3, 6, 7, 12, 14, 16, 18, 24, 27, 29, 31])

export function Tiles({ now }: { now: Date }) {
  const exam = nextExam(now)
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
      <Tile wide title="past papers" href="/features/past-papers">
        <Papers />
      </Tile>
      <Tile wide title="mess menu" href="/features/mess-menu">
        <Suspense fallback={<div className="h-[7.5rem]" />}>
          <NextMeal now={now} />
        </Suspense>
      </Tile>
      <Tile title="academic calendar" href="/features/vtop/calendar">
        <p className="flex items-end gap-3">
          <span className={figure}>{exam?.days ?? 0}</span>
          <span className="leading-snug text-muted-foreground">
            {exam?.days === 1 ? 'day' : 'days'} to
            <br />
            {exam?.name.replace(' begins', '') ?? 'the next term'}
          </span>
        </p>
      </Tile>
      <Tile title="attendance" href="/features/vtop/attendance">
        <div>
          <p className={figure}>
            84<span className="text-[.5em]">%</span>
          </p>
          <div aria-hidden className="mt-5 flex h-7 gap-0.5">
            {Array.from({ length: 32 }, (_, i) => (
              <span
                key={i}
                className={'flex-1 rounded-[2px] ' + (i < 27 ? 'bg-primary' : 'bg-edge')}
              />
            ))}
          </div>
        </div>
      </Tile>
      <Tile title="grades" href="/features/vtop/grades">
        <div>
          <p className={figure}>9.20</p>
          <div aria-hidden className="mt-5 flex gap-1.5 text-sm">
            {['S', 'A', 'B', 'A', 'S'].map((grade, i) => (
              <span
                key={i}
                className={
                  'grid h-7 flex-1 place-items-center rounded-lg ' +
                  (grade === 'S' ? 'bg-primary text-primary-foreground' : 'bg-secondary')
                }
              >
                {grade}
              </span>
            ))}
          </div>
        </div>
      </Tile>
      <Tile wide title="timetable" href="/features/vtop/timetable">
        <div aria-hidden className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: 35 }, (_, i) => (
            <span
              key={i}
              className={'h-6 rounded-md ' + (taken.has(i) ? 'bg-primary' : 'bg-secondary')}
            />
          ))}
        </div>
      </Tile>
      <Tile wide title="VTOP in chat" href="/features/vtop">
        <div className="grid gap-2.5">
          <p className="justify-self-end rounded-[18px] bg-secondary px-4 py-2.5">
            can i skip networks tomorrow?
          </p>
          <p className="max-w-[24rem] text-[1.0625rem] leading-relaxed text-muted-foreground">
            yes. you’re at 84% and can miss four more.
          </p>
        </div>
      </Tile>
    </div>
  )
}
