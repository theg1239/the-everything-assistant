import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import styles from './campus-tower.module.css'

/**
 * Front elevation of the campus's stepped tower, drawn from a photo.
 * One unit is about a quarter of a photo pixel; x runs from the centre line, y down from the sky.
 * Eye level is the ground, so faces that come forward rise and faces that turn away fall.
 */
type Point = readonly [x: number, y: number]

const GROUND = 900
const ROWS = 7
const PITCH = 95
const COLUMN = 91
const WINDOW = { top: 49, height: 34, width: 32, gap: 7 }

const parapet = (row: number) => 195 + row * PITCH
const columnCentre = (column: number) => -(460 + COLUMN * column)
const lastColumn = (row: number) => 6 + Math.min(row, 5)
const edge = (row: number) => columnCentre(lastColumn(row)) - 50
const rise = (y: number, amount: number) => y - (GROUND - y) * amount

/** Bays run from their first row to the ground; the inner one also has a cap above the roof. */
const BAYS = [
  { column: -2, row: 0, cap: 105 },
  { column: 2, row: 1 },
  { column: 6, row: 3 },
  { column: 10, row: 5 },
]

const line = (...points: Point[]) =>
  'M' + points.map(([x, y]) => `${+x.toFixed(1)} ${+y.toFixed(1)}`).join('L')
const shape = (...points: Point[]) => line(...points) + 'Z'
const box = (x: number, y: number, width: number, height: number) =>
  `M${x} ${y}h${width}v${height}h${-width}z`

const inBay = (column: number, row: number) =>
  BAYS.some(bay => row >= bay.row && (column === bay.column || column === bay.column + 1))

const windowPair = (column: number, row: number) => {
  const x = columnCentre(column)
  const y = parapet(row) + WINDOW.top
  return [x - WINDOW.width - WINDOW.gap / 2, x + WINDOW.gap / 2].map(left =>
    box(left, y, WINDOW.width, WINDOW.height)
  )
}

function floor(row: number) {
  const top = parapet(row)
  const bottom = row === ROWS - 1 ? GROUND : parapet(row + 1)
  const front = edge(row)
  const back = front - 62
  const turn = (y: number): Point => [back, rise(y, -0.07)]
  const windows: string[] = []
  for (let column = -3; column <= lastColumn(row); column++) {
    if (!inBay(column, row)) windows.push(...windowPair(column, row))
  }
  const sill = top + WINDOW.top
  windows.push(
    shape(
      [front - 14, rise(sill, -0.016)],
      [back + 12, rise(sill, -0.056)],
      [back + 12, rise(sill + WINDOW.height, -0.056)],
      [front - 14, rise(sill + WINDOW.height, -0.016)]
    )
  )
  return {
    mass: shape([0, top], [front, top], turn(top), turn(bottom), [front, bottom], [0, bottom]),
    bands: [top + 28, top + 41].map(y => line([0, y], [front, y], turn(y))).join(''),
    corner: line([front, top], [front, bottom]),
    windows: windows.join(''),
  }
}

function bay({ column, row, cap }: (typeof BAYS)[number]) {
  const x = columnCentre(column) - COLUMN / 2
  const half = 88
  const inner = 58
  const top = cap ?? parapet(row)
  const head = top + 44
  const fold = (y: number, width: number): Point[] => [
    [x - width, y],
    [x, rise(y, 0.035)],
    [x + width, y],
  ]
  const facets: string[] = []
  const windows: string[] = []
  for (let r = row; r < ROWS; r++) {
    const y = parapet(r)
    if (r > row || cap) facets.push(line(...fold(y, inner)), line(...fold(y + 41, inner)))
    for (const side of [-1, 1]) {
      const at = (near: number, level: number): Point => [
        x + side * near,
        rise(level, 0.035 * (1 - near / inner)),
      ]
      const sill = y + WINDOW.top
      windows.push(
        shape(at(8, sill), at(50, sill), at(50, sill + WINDOW.height), at(8, sill + WINDOW.height))
      )
    }
  }
  return {
    mass: shape(...fold(top, half), [x + half, GROUND], [x - half, GROUND]),
    glass: [-1, 1]
      .map(side => box(side < 0 ? x - half + 2 : x + inner, head, half - inner - 2, GROUND - head))
      .join(''),
    cap: shape(...fold(top, half), ...fold(head, half).reverse()),
    facets: facets.join('') + line([x, rise(top, 0.035)], [x, GROUND]),
    windows: windows.join(''),
  }
}

const floors = Array.from({ length: ROWS }, (_, row) => floor(row))
const bays = BAYS.map(bay)

/** Lit rooms, as [side, column, row, which window of the pair]. */
const LIT: [side: 1 | -1, column: number, row: number, pane: 0 | 1][] = [
  [1, 1, 0, 0],
  [1, 1, 0, 1],
  [1, 4, 2, 1],
  [1, 0, 3, 0],
  [1, 8, 4, 0],
  [1, 8, 4, 1],
  [1, 5, 5, 1],
  [1, -3, 4, 0],
  [1, 9, 6, 0],
  [1, 1, 6, 1],
  [-1, 4, 0, 0],
  [-1, 0, 1, 1],
  [-1, 5, 2, 0],
  [-1, 5, 2, 1],
  [-1, 1, 4, 0],
  [-1, 9, 4, 1],
  [-1, -3, 2, 1],
  [-1, 4, 5, 0],
  [-1, 0, 6, 0],
  [-1, 0, 6, 1],
  [-1, 8, 6, 1],
  [-1, 6, 1, 1],
]
/** Each lit room is its own drawing, so the lights can go on and off through the night. */
const Lit = ({ side }: { side: 1 | -1 }) =>
  LIT.map(([at, column, row, pane], i) =>
    at === side ? (
      <path key={i} className={styles.lit} d={windowPair(column, row)[pane]} style={order(i)} />
    ) : null
  )

const order = (n: number) => ({ '--n': n }) as CSSProperties

const joints = Array.from({ length: 9 }, (_, i) => 290 + i * 47)
const mast = Array.from({ length: 6 }, (_, i) => 45 + i * 25)

function Wing() {
  return (
    <>
      {floors.map((part, row) => (
        <g key={row}>
          <path className={styles.mass} d={part.mass} />
          <path d={part.bands + part.corner} />
          <path className={styles.window} d={part.windows} style={order(ROWS - row)} />
        </g>
      ))}
      {bays.map((part, i) => (
        <g key={i}>
          <path className={styles.mass} d={part.mass} />
          <path className={styles.glass} d={part.glass} />
          <path d={part.facets} />
          <path className={styles.window} d={part.windows} style={order(4 + i)} />
          <path className={styles.mass} d={part.cap} />
        </g>
      ))}
    </>
  )
}

/** The tower alone, for drawings that bring their own sky and ground. */
export function Tower() {
  return (
    <>
      <path
        className={styles.mass}
        d={
          box(-958, 42, 34, 160) +
          box(-924, 36, 140, 170) +
          box(392, 82, 40, 130) +
          box(432, 76, 134, 130)
        }
      />
      <path
        className={styles.window}
        d={
          box(-900, 62, 26, 18) +
          box(-838, 62, 26, 18) +
          box(454, 100, 24, 16) +
          box(516, 100, 24, 16)
        }
      />
      <path d={`M-766 200V28M-726 200V28${mast.map(y => `M-766 ${y}h40l-40 25`).join('')}`} />
      <path className={styles.mass} d="M-240 200V150H-112L-76 132H76L112 150H240V200Z" />
      <Wing />
      <g transform="scale(-1 1)">
        <Wing />
      </g>
      <Lit side={1} />
      <g transform="scale(-1 1)">
        <Lit side={-1} />
      </g>

      <path className={styles.mass} d="M-132 716V246L0 150L132 246V716Z" />
      <path className={styles.glass} d="M-114 702V254L0 171L114 254V702Z" />
      <path d={joints.map(y => `M-114 ${y}H114`).join('')} opacity="0.5" />
      <path className={styles.mass} d="M-52 702V284L0 240L52 284V702Z" />
      <path d={`M-36 702V276M36 702V276${joints.map(y => `M-36 ${y}H36`).join('')}`} />

      <path className={styles.mass} d="M-296 900V768H296V900Z" />
      <path d="M-296 786H296M-210 900V826H-164V900M210 900V826H164V900" />
      <path className={styles.lit} d="M-104 900V832H104V900Z" />
      <path className={styles.mass} d="M-134 822L0 716L134 822Z" />
      <path d="M-104 811L0 730L104 811ZM-52 832V900M0 832V900M52 832V900" />
    </>
  )
}

export function CampusTower({ className }: { className?: string }) {
  return (
    <svg className={cn(styles.tower, className)} viewBox="-1640 0 3280 900" aria-hidden="true">
      <path
        className={styles.hills}
        d="M-4600 560L-3900 430L-3300 520L-2700 350L-2250 470L-1850 380L-1560 455L-1330 400L-900 560M900 560L1290 430L1520 480L1900 340L2300 470L2800 380L3400 500L4000 410L4600 540"
      />
      <Tower />
      <path d="M-4600 899H4600" />
    </svg>
  )
}
