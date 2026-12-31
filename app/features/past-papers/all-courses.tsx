'use client'

import Link from 'next/link'

export function AllCourses({ courses }: { courses: [code: string, name: string][] }) {
  return (
    <ul className="-mx-2.5 gap-x-6 sm:columns-2 lg:columns-3 [&_a]:flex [&_a]:min-h-11 [&_a]:items-baseline [&_a]:justify-between [&_a]:gap-4 [&_a]:rounded-xl [&_a]:px-2.5 [&_a]:py-2.5 [&_a]:leading-snug [&_a]:text-muted-foreground [&_a]:transition-colors [&_a]:duration-150 hover:[&_a]:text-foreground [&_b]:shrink-0 [&_b]:text-sm [&_b]:font-normal [&_b]:tabular-nums [&_li]:break-inside-avoid">
      {courses.map(([code, name]) => (
        <li key={code}>
          <Link href={'/features/past-papers/course/' + code.toLowerCase()} prefetch={false}>
            {name} <b>{code}</b>
          </Link>
        </li>
      ))}
    </ul>
  )
}
