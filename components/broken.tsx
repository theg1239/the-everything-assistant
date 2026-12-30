import { smv, Drawing } from './buildings'
import tower from './campus-tower.module.css'
import { primary } from './settings/controls'

export function Broken() {
  return (
    <main
      id="main-content"
      className="grid min-h-full place-content-center justify-items-center gap-5 bg-background px-6 py-16 text-center text-foreground"
    >
      <svg
        className={tower.tower + ' h-40 w-auto [--glow:0] [--ground:hsl(var(--background))]'}
        viewBox={`0 0 ${smv.width} 302`}
        aria-hidden
      >
        <Drawing of={smv} />
        <path d={`M-60 300H${smv.width + 60}`} />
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
