import { cn } from '@/lib/utils'
import styles from './campus-tower.module.css'

/**
 * A campus block seen from its corner, in two-point perspective.
 * `x` is the near corner and `left`/`right` are how far each side runs back towards its
 * vanishing point.
 */
interface Block {
  x: number
  height: number
  floors: number
  left: number
  right: number
  bays: readonly [left: number, right: number]
}

const GROUND = 240
const HORIZON = 222
const VANISH = [-420, 640] as const
const MAIN: Block = { x: 172, height: 196, floors: 7, left: 0.22, right: 0.2, bays: [6, 5] }
const ANNEXE: Block = { x: 66, height: 84, floors: 3, left: 0.13, right: 0.16, bays: [4, 5] }

function draw(block: Block) {
  const { x, height, floors, bays } = block
  const storey = height / floors
  const at = (side: 0 | 1, t: number, y: number) => {
    const scale = 1 / (1 + (side ? block.right : block.left) * t)
    const px = x + (VANISH[side] - x) * (1 - scale)
    const py = HORIZON + (GROUND - y - HORIZON) * scale
    return `${px.toFixed(1)} ${py.toFixed(1)}`
  }
  const line = (...points: string[]) => 'M' + points.join('L')
  const rows = Array.from({ length: floors }, (_, floor) =>
    ([0, 1] as const)
      .flatMap(side =>
        Array.from({ length: bays[side] }, (_, bay) => {
          const from = (bay + 0.14) / bays[side]
          const to = (bay + 0.86) / bays[side]
          const low = (floor + 0.2) * storey
          const high = (floor + 0.68) * storey
          return line(at(side, from, low), at(side, to, low), at(side, to, high), at(side, from, high)) + 'Z'
        })
      )
      .join('')
  )
  const slabs = Array.from({ length: floors }, (_, floor) => {
    const y = (floor + 1) * storey
    return [y, y - storey * 0.18].map(h => line(at(0, 1, h), at(0, 0, h), at(1, 1, h))).join('')
  }).join('')
  return {
    rows,
    slabs: slabs + line(at(0, 0, 0), at(0, 0, height)),
    mass:
      line(at(0, 1, 0), at(0, 1, height), at(0, 0, height), at(1, 1, height), at(1, 1, 0), at(0, 0, 0)) + 'Z',
    roof: line(
      at(0, 0.6, height), at(0, 0.6, height + 16), at(0, 0.12, height + 16),
      at(1, 0.4, height + 15), at(1, 0.4, height)
    ),
  }
}

const main = draw(MAIN)
const annexe = draw(ANNEXE)

/** `floor` lights that storey; ground is 0. */
export function CampusBlock({ floor, className }: { floor?: number; className?: string }) {
  const lit = floor === undefined ? -1 : Math.min(floor, MAIN.floors - 1)
  return (
    <svg
      viewBox="0 0 270 240"
      aria-hidden="true"
      className={cn(styles.tower, '[--ground:hsl(var(--popover))]', className)}
    >
      <g opacity="0.6">
        <path className={styles.mass} d={annexe.mass} />
        <path d={annexe.slabs} />
        <path className={styles.window} d={annexe.rows.join('')} />
      </g>
      <path className={styles.mass} d={main.roof} />
      <path className={styles.mass} d={main.mass} />
      <path d={main.slabs} />
      {main.rows.map((d, row) => (
        <path key={row} className={row === lit ? styles.lit : styles.window} d={d} />
      ))}
    </svg>
  )
}
