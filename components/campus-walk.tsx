import type { CSSProperties } from 'react'
import { block, Drawing, faculty, gate, library, mess, office, room, Tree } from './buildings'
import styles from './buildings.module.css'
import { Tower } from './campus-tower'
import tower from './campus-tower.module.css'

/** Where the walk stops: the middle of each view, and the sky above it. */
const stops = {
  tower: { x: 0, moon: [-34, -20, 0.24], dusk: 5 },
  block: { x: 745, moon: [-23, -38, 0.24], dusk: 8 },
  library: { x: 1405, moon: [23, -44, 0.24], dusk: 11 },
  mess: { x: 1945, moon: [-30, -40, 0.24], dusk: 13 },
  gate: { x: 2520, moon: [0, -46, 0.24], dusk: 11 },
  room: { x: 3060, moon: [32, -34, 0.24], dusk: 8 },
  road: { x: 3860, moon: [0, 0, 1], dusk: 20 },
} as const satisfies Record<string, { x: number; moon: [number, number, number]; dusk: number }>
export type Stop = keyof typeof stops

const shown = [
  { stop: 'block', x: 620, of: block },
  { stop: 'library', x: 1240, of: library },
  { stop: 'mess', x: 1765, of: mess },
  { stop: 'gate', x: 2320, of: gate },
  { stop: 'room', x: 2890, of: room },
  { stop: undefined, x: 895, of: faculty },
  { stop: undefined, x: 3300, of: office },
] as const
const trees = [
  [578, 0.9],
  [600, 0.7],
  [1226, 0.8],
  [1592, 1],
  [1722, 0.75],
  [2160, 0.9],
  [2190, 0.7],
  [2256, 1],
  [2768, 0.8],
  [2850, 1],
  [3262, 0.8],
  [3610, 1.1],
  [3666, 0.8],
  [4056, 0.8],
  [4110, 1.15],
] as const

const stars =
  'M40 30h.01M118 62h.01M196 22h.01M262 74h.01M330 34h.01M402 58h.01M468 20h.01M540 70h.01M574 96h.01M84 104h.01M300 110h.01M512 112h.01'
const pan = (x: number) => ({ translate: `${((-x / 4400) * 100).toFixed(3)}% 0` })

/** One long drawing of the campus. Moving to a stop walks there and puts its lights on. */
export function CampusWalk({ at }: { at: Stop }) {
  const {
    x,
    moon: [mx, my, ms],
    dusk,
  } = stops[at]
  return (
    <div
      aria-hidden
      className={styles.walk}
      style={
        {
          '--dusk': dusk + '%',
          '--mx': mx + 'cqi',
          '--my': at === 'road' ? 'calc(100cqh - 164px)' : `calc(${my}px + var(--drop))`,
          '--ms': ms,
          '--stars': at === 'road' ? 0 : 0.7,
        } as CSSProperties
      }
    >
      <svg className={styles.stars} viewBox="0 0 640 240" preserveAspectRatio="xMidYMin slice">
        <path d={stars} />
      </svg>
      <div className={styles.moon} />
      <svg className={`${tower.tower} ${styles.far}`} viewBox="0 0 4400 200" style={pan(x * 0.4)}>
        <path d="M-1200 210V130L-900 70L-640 120L-380 40L-120 104L120 60L380 130L640 50L900 112L1180 66L1420 126L1700 44L1960 110L2240 72L2500 128L2760 58L3040 116L3400 60L3800 120L4400 80V210Z" />
      </svg>
      <svg className={`${tower.tower} ${styles.near}`} viewBox="0 0 4400 312" style={pan(x)}>
        <g className={styles.stop} data-on={at === 'tower' || undefined}>
          <g transform="translate(0 30) scale(.3)">
            <Tower />
          </g>
        </g>
        {trees.map(([left, size]) => (
          <Tree key={left} x={left} size={size} />
        ))}
        {shown.map(({ stop, x: left, of }) => (
          <g
            key={left}
            className={styles.stop}
            data-on={stop === at || undefined}
            transform={`translate(${left} 0)`}
          >
            <Drawing of={of} />
          </g>
        ))}
        <path d="M-1200 300H5600" />
      </svg>
    </div>
  )
}
