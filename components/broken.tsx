import { faculty, Drawing } from './buildings'
import tower from './campus-tower.module.css'
import { primary } from './settings/controls'

/** The lights are out. Loading the page again usually brings them back. */
export function Broken() {
  return (
    <main
      id="main-content"
      className="grid min-h-full place-content-center justify-items-center gap-5 bg-background px-6 py-16 text-center text-foreground"
    >
      <svg
        className={tower.tower + ' h-40 w-auto [--glow:0] [--ground:hsl(var(--background))]'}
        viewBox={`0 0 ${faculty.width} 302`}
        aria-hidden
      >
        <Drawing of={faculty} />
        <path d={`M-60 300H${faculty.width + 60}`} />
      </svg>
      <h1 className="text-[1.75rem] font-light tracking-[-.03em]">this page didn’t load</h1>
      <div className="flex gap-2">
        <button className={primary} onClick={() => location.reload()}>
          try again
        </button>
        <a className="flex min-h-[2.75rem] items-center rounded-xl px-4 text-sm" href="/">
          go home
        </a>
      </div>
    </main>
  )
}
