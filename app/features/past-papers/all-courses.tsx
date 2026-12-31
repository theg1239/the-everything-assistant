'use client'

import Link from 'next/link'

export function AllCourses({ letters }: { letters: [string, [code: string, name: string][]][] }) {
  return (
    <>
      <nav aria-label="courses by letter" className="-mx-1 mb-10 flex flex-wrap gap-1">
        {letters.map(([letter]) => (
          <a
            key={letter}
            href={'#' + letter}
            className="grid size-11 place-items-center rounded-xl text-lg text-muted-foreground transition-colors duration-150 hover:bg-foreground/[.06] hover:text-foreground"
          >
            {letter}
          </a>
        ))}
      </nav>
      {letters.map(([letter, courses]) => (
        <section
          key={letter}
          id={letter}
          aria-label={letter}
          className="grid scroll-mt-20 gap-x-10 pt-8 lg:grid-cols-[5rem_1fr] [&:first-of-type]:pt-0"
        >
          <h3 className="pb-2 text-[2.5rem] font-light leading-none tracking-[-0.05em] text-primary lg:pt-1.5">
            {letter}
          </h3>
          <ul className="-mx-2.5 gap-x-8 sm:columns-2 [&_a]:flex [&_a]:min-h-11 [&_a]:items-baseline [&_a]:justify-between [&_a]:gap-4 [&_a]:rounded-xl [&_a]:px-2.5 [&_a]:py-2.5 [&_a]:leading-snug [&_a]:transition-colors [&_a]:duration-150 hover:[&_a]:bg-foreground/[.06] [&_b]:shrink-0 [&_b]:text-sm [&_b]:font-normal [&_b]:tabular-nums [&_b]:text-muted-foreground [&_li]:break-inside-avoid">
            {courses.map(([code, name]) => (
              <li key={code}>
                <Link href={'/features/past-papers/course/' + code.toLowerCase()} prefetch={false}>
                  {name} <b>{code}</b>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
