'use client'

import { useEffect, useState } from 'react'

export function Contents({ sections }: { sections: readonly { id: string; heading: string }[] }) {
  const [current, setCurrent] = useState(sections[0]?.id)
  useEffect(() => {
    const seen = new IntersectionObserver(
      entries => {
        const entered = entries.find(entry => entry.isIntersecting)
        if (entered) setCurrent(entered.target.id)
      },
      { rootMargin: '-12% 0px -72% 0px' }
    )
    for (const { id } of sections) {
      const section = document.getElementById(id)
      if (section) seen.observe(section)
    }
    return () => seen.disconnect()
  }, [sections])
  return (
    <nav aria-label="on this page" className="sticky top-10 hidden lg:block">
      <ul className="grid gap-1">
        {sections.map(({ id, heading }) => (
          <li key={id}>
            <a
              href={'#' + id}
              aria-current={current === id ? 'location' : undefined}
              className={
                'block rounded-xl px-3.5 py-2 text-pretty text-[.9375rem] leading-snug transition-colors duration-150 ' +
                (current === id
                  ? 'bg-foreground/[.07] text-foreground'
                  : 'text-muted-foreground hover:text-foreground')
              }
            >
              {heading}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
