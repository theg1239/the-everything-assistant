import type { CSSProperties } from 'react'
import {
  auditorium,
  canteen,
  Drawing,
  gandhi,
  gate,
  hostel,
  hostelF,
  library,
  mb,
  prp,
  sjt,
  smv,
  Tree,
} from './buildings'
import styles from './buildings.module.css'
import { Tower } from './campus-tower'
import tower from './campus-tower.module.css'

/** Where the walk stops: the middle of each view, and the sky above it. */
const stops = {
  tower: { x: 0, moon: [-34, -20, 0.24], dusk: 5 },
  block: { x: 960, moon: [-23, -38, 0.24], dusk: 8 },
  library: { x: 1860, moon: [23, -44, 0.24], dusk: 11 },
  mess: { x: 2470, moon: [-30, -40, 0.24], dusk: 13 },
  gate: { x: 3120, moon: [0, -46, 0.24], dusk: 11 },
  room: { x: 3820, moon: [32, -34, 0.24], dusk: 8 },
  road: { x: 4720, moon: [0, 0, 1], dusk: 20 },
} as const satisfies Record<string, { x: number; moon: [number, number, number]; dusk: number }>
export type Stop = keyof typeof stops

const WALK_WIDTH = 5400

/**
 * Real campus blocks placed along the tutorial walk in campus-inspired order:
 * TT -> PRP -> SJT -> Gandhi -> Library -> Canteen -> Main Gate -> M Block Hostel -> SMV -> MB -> Road.
 */
const shown = [
  { stop: undefined, x: 410, of: prp, scale: 0.78 },
  { stop: 'block', x: 760, of: sjt, scale: 0.96 },
  { stop: undefined, x: 1215, of: gandhi, scale: 0.8 },
  { stop: undefined, x: 1490, of: auditorium, scale: 0.76 },
  { stop: 'library', x: 1700, of: library, scale: 0.94 },
  { stop: 'mess', x: 2325, of: canteen, scale: 1.02 },
  { stop: undefined, x: 2635, of: hostelF, scale: 0.8 },
  { stop: 'gate', x: 2910, of: gate, scale: 0.94 },
  { stop: 'room', x: 3680, of: hostel, scale: 0.96 },
  { stop: undefined, x: 4005, of: smv, scale: 0.84 },
  { stop: undefined, x: 4330, of: mb, scale: 0.82 },
] as const

const trees: readonly [x: number, size: number, kind: 0 | 1 | 2][] = [
  [370, 0.9, 1],
  [724, 0.85, 2],
  [1186, 0.92, 0],
  [1474, 0.8, 1],
  [1678, 0.95, 2],
  [2054, 1.0, 1],
  [2280, 0.85, 0],
  [2615, 0.9, 1],
  [2890, 0.86, 2],
  [3358, 0.95, 2],
  [3640, 1.0, 1],
  [3985, 0.88, 0],
  [4308, 0.92, 2],
  [4740, 1.05, 1],
  [4860, 0.85, 0],
  [5020, 1.1, 2],
]

const lamps = [680, 1140, 1620, 2240, 2860, 3580, 4260, 4680]

const stars =
  'M40 30h.01M118 62h.01M196 22h.01M262 74h.01M330 34h.01M402 58h.01M468 20h.01M540 70h.01M574 96h.01M84 104h.01M300 110h.01M512 112h.01'
const pan = (x: number) => ({ translate: `${((-x / WALK_WIDTH) * 100).toFixed(3)}% 0` })

/** One long drawing of the campus. Moving to a stop walks there and puts its lights on. */
export function CampusWalk({ at, moon = true }: { at: Stop; moon?: boolean }) {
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
          '--my':
            at === 'road'
              ? 'calc(100cqh - 10.25rem)'
              : `calc(${(my / 16).toFixed(3)}rem + var(--drop))`,
          '--ms': ms,
          '--stars': at === 'road' ? 0 : 0.7,
        } as CSSProperties
      }
    >
      <svg className={styles.stars} viewBox="0 0 640 240" preserveAspectRatio="xMidYMin slice">
        <path d={stars} />
      </svg>
      {moon && <div className={styles.moon} />}
      <svg
        className={`${tower.tower} ${styles.far}`}
        viewBox={`0 0 ${WALK_WIDTH} 200`}
        style={pan(x * 0.4)}
      >
        <path d="M-1200 210V130L-900 70L-640 120L-380 40L-120 104L120 60L380 130L640 50L900 112L1180 66L1420 126L1700 44L1960 110L2240 72L2500 128L2760 58L3040 116L3400 60L3800 120L4240 68L4680 114L5140 64L5600 108V210Z" />
      </svg>
      <svg
        className={`${tower.tower} ${styles.near}`}
        viewBox={`0 0 ${WALK_WIDTH} 312`}
        style={pan(x)}
      >
        <g className={styles.stop} data-on={at === 'tower' || undefined}>
          <g transform="translate(0 30) scale(.3)">
            <Tower />
          </g>
        </g>
        {trees.map(([left, size, kind]) => (
          <Tree key={left} x={left} size={size} kind={kind} />
        ))}
        {shown.map(({ stop, x: left, of, scale }) => (
          <g
            key={left}
            className={styles.stop}
            data-on={stop === at || undefined}
            transform={`translate(${left} ${300 - 300 * scale}) scale(${scale})`}
          >
            <Drawing of={of} />
          </g>
        ))}
        {lamps.map(lx => (
          <g key={lx} transform={`translate(${lx} 300)`}>
            <path className={styles.lampPost} d="M0 0V-36m0-32l7-4" />
            <circle className={styles.lampGlow} cx={7} cy={-36} r={2.2} />
          </g>
        ))}
        <path d="M-1200 300H6600" />
      </svg>
    </div>
  )
}
