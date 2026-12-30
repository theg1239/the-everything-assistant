import type { CSSProperties } from 'react'
import { block, Drawing, faculty, library, mess, office, Tree } from '../buildings'
import styles from '../buildings.module.css'
import tower from '../campus-tower.module.css'
import type { Tool } from './lookups'

const plots = [
  ['past papers', library],
  ['mess menu', mess],
  ['syllabi', block],
  ['faculty', faculty],
  ['placements', office],
] as const satisfies [Tool, unknown][]

/** A street of things to look up. Point at a building and its rooms light. */
export function Street({ open, busy }: { open: (tool: Tool) => void; busy: boolean }) {
  return (
    <nav aria-label="lookups" className={styles.street} data-busy={busy || undefined}>
      {plots.map(([name, building], i) => (
        <button
          key={name}
          className={styles.plot}
          style={{ '--w': building.width, '--i': i } as CSSProperties}
          disabled={busy}
          onClick={() => open(name)}
        >
          <svg className={tower.tower} viewBox={`0 0 ${building.width} 300`} aria-hidden>
            {i % 2 === 0 && <Tree x={building.width - 2} size={0.9} />}
            <Drawing of={building} first={i * 2} />
            {i % 2 === 1 && <Tree x={4} size={0.75} />}
          </svg>
          <span>{name}</span>
        </button>
      ))}
    </nav>
  )
}
